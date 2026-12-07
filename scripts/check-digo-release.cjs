// Strictly isolated browser smoke test: never uses a real Supabase account.
// Generate a normal local build with the isolated.invalid fixture first.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const base = process.env.PREVIEW_URL || "http://127.0.0.1:4173";
const output = process.env.VISUAL_OUTPUT || "docs/visual";
const id = "11111111-1111-4111-8111-111111111111";
const patient = "33333333-3333-4333-8333-333333333333";
const now = new Date().toISOString();
const user = { id, email: "ensaio@example.test", aud: "authenticated", role: "authenticated",
  created_at: now, email_confirmed_at: now, app_metadata: {}, user_metadata: {} };
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const session = { user, access_token: encode({ alg: "HS256" })+"."+encode({sub:id, exp:Math.floor(Date.now()/1000)+3600})+".test",
  refresh_token: "test", expires_in: 3600, token_type: "bearer" };
(async () => {
  fs.mkdirSync(output, { recursive: true });
  // Refuse to exercise a non-isolated build.
  const build = process.env.BUILD_DIR || "dist";
  const assets = fs.readdirSync(build+"/assets").filter(name => name.endsWith(".js"));
  assert(assets.some(name => fs.readFileSync(build+"/assets/"+name,"utf8").includes("https://isolated.invalid")), "Build não isolado; interrompido.");
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE ||
    (process.platform === "win32" ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" : "/usr/bin/chromium"), headless: true });
  try {
    for (const width of [1536, 1024, 390]) {
      const context = await browser.newContext({ viewport: {width, height: 850}, serviceWorkers: "block", locale:"pt-BR" });
      let signInCalls=0;
      await context.route("**/*", async route => {
        const request=route.request(), url=new URL(request.url());
        if (url.origin===base) {
          if(url.pathname==="/api/communication-mode") return route.fulfill({json:{configured:false,locked:false}});
          return route.continue();
        }
        if (url.host!=="isolated.invalid") return route.abort();
        const name=url.pathname.split("/").pop();
        const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,PATCH,DELETE,OPTIONS"};
        if(request.method()==="OPTIONS") return route.fulfill({status:204,headers});
        const profile={id,nome:"Marina",role:"responsavel"};
        const object=request.headers().accept?.includes("vnd.pgrst.object");
        if(name==="token") signInCalls++;
        const data={token:session,user,
          caa_profiles:object?profile:[profile],
          criancas:[{id:patient,usuario_id:id,nome:"Alex",created_at:now,updated_at:now}],
          has_caa_board_access:true,
          summarize_caa_activity:{days:[]}
        }[name] ?? (object?null:[]);
        return route.fulfill({json:data,headers});
      });
      const page=await context.newPage();
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.addInitScript(()=>sessionStorage.setItem("comunica-demo-auth-v1","responsavel"));
      await page.goto(base+"/prancha");
      await page.getByRole("heading",{name:"Entrar no Digo"}).waitFor();
      assert.equal(await page.getByRole("button",{name:/demonstração|demonstrativo/i}).count(),0);
      assert.equal(await page.getByRole("button",{name:"Falar Eu",exact:true}).count(),0);
      await page.fill("#auth-email",user.email);
      await page.fill("#auth-password","senha-ficticia");
      await page.getByRole("button",{name:"Entrar na minha conta"}).click();
      await page.getByRole("button",{name:"Falar Eu",exact:true}).waitFor({timeout:20000});
      assert(signInCalls>0);
      assert.equal(await page.locator(".board-card-grid .kid-card").count(),49);
      await page.getByRole("button",{name:"Falar Eu",exact:true}).click();
      await page.getByRole("button",{name:"Falar Mais",exact:true}).click();
      await page.getByRole("button",{name:"Ops, remover último"}).click();
      assert.match(await page.getByRole("group",{name:"Símbolos da frase"}).innerText(),/Eu/);
      assert.doesNotMatch(await page.getByRole("group",{name:"Símbolos da frase"}).innerText(),/Mais/);
      await page.getByRole("button",{name:"Categorias",exact:true}).click();
      const grid=page.getByRole("group",{name:"Categorias disponíveis"});
      await grid.waitFor();
      const check=await page.locator(".kid-folders .kid-folder,.kid-area-grid .kid-tab").evaluateAll(async cards=>{
        const failures=[];
        for(const button of cards){
          const img=button.querySelector("img"), label=button.querySelector(".kid-category-label");
          if (!img||!label){failures.push(button.innerText+" sem imagem/label");continue;}
          img.loading="eager";try{await img.decode();}catch{failures.push(button.innerText+" imagem inválida");}
          const b=button.getBoundingClientRect(),r=label.getBoundingClientRect();
          if(r.left<b.left-1||r.right>b.right+1||label.scrollWidth>label.clientWidth+1)failures.push(button.innerText+" texto cortado");
        }
        return {count:cards.length,failures};
      });
      assert.equal(check.count,15);
      assert.deepEqual(check.failures,[]);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      const columns=await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
      assert.equal(columns,width===390?2:4);
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:output+"/release-categorias-"+width+".png",fullPage:true});
      await grid.getByRole("button",{name:"Necessidades",exact:true}).click();
      await page.getByRole("heading",{name:"Necessidades",exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Falar Água",exact:true}).count(),1);
      assert.deepEqual(errors,[]);
      console.log("OK",width,"px; autenticação real via fixture, sessão fictícia ignorada, 49 cartões, 15 cartões de categoria/área, sem cortes e Ops funcional.");
      await context.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
