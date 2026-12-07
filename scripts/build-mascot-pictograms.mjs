/** Builds local, self-contained teaching diagrams around the supplied mascots.
 * Raster illustrations are generated separately; this script does not repaint them.
 * Run: node scripts/build-mascot-pictograms.mjs
 */
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const sharp = require(process.env.COMUNICA_SHARP_PATH || "sharp");
const root = path.resolve(import.meta.dirname, "..");
const directory = path.join(root, "public/mascotes");
const inputDirectory = process.env.COMUNICA_MASCOT_SOURCE || directory;
await fs.mkdir(directory, { recursive: true });
const catalog = JSON.parse(await fs.readFile(path.join(root, "src/data/board-catalog.generated.json"), "utf8"));
const navy = "#143e69", yellow = "#ffc928", orange = "#ff8744", blue = "#377ed6", cream = "#fff2d9", green = "#43864b", red = "#cf4349";

// Resizing/encoding preserves the original illustrations and their alpha.
for (const name of await fs.readdir(inputDirectory)) {
  if (!name.endsWith("-original.png")) continue;
  const output = name.replace("-original.png", ".webp");
  await sharp(path.join(inputDirectory, name)).resize(480, 480, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88, alphaQuality: 100 }).toFile(path.join(directory, output));
}
// The supplied reference is a 4 × 4 atlas. Extract its existing artwork without repainting it.
if (process.env.COMUNICA_IDEAS_ATLAS) {
  const atlas = process.env.COMUNICA_IDEAS_ATLAS;
  const {width,height} = await sharp(atlas).metadata();
  const cells = {conseguir:7, jogar:11, virar:12, trabalho:14};
  for (const [name,index] of Object.entries(cells)) {
    const x=index%4,y=Math.floor(index/4);
    const left=Math.round(width*x/4),top=Math.round(height*y/4);
    await sharp(atlas).extract({left,top,width:Math.round(width*(x+1)/4)-left,height:Math.round(height*(y+1)/4)-top})
      .webp({quality:92,alphaQuality:100}).toFile(path.join(directory,name+".webp"));
  }
}
const embedded = new Map();
async function mascot(name, x=18, y=86, w=110, h=150) {
  if (!embedded.has(name)) embedded.set(name, "data:image/webp;base64," + (await sharp(path.join(directory, name + ".webp")).resize(240,240,{fit:"inside"}).webp({quality:82,alphaQuality:100}).toBuffer()).toString("base64"));
  return `<image href="${embedded.get(name)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
}
const shape = (body, fill=cream) => `<g fill="${fill}" stroke="${navy}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
const arrow = (x1,y1,x2,y2,color=navy) => `<path d="M${x1} ${y1} L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" marker-end="url(#arrow)"/>`;
const check = (x=184,y=46) => `<circle cx="${x}" cy="${y}" r="24" fill="#edf7e7" stroke="${green}" stroke-width="5"/><path d="m${x-12} ${y} 8 9 17-20" fill="none" stroke="${green}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
const cross = (x=190,y=52) => `<circle cx="${x}" cy="${y}" r="25" fill="#fff1ee" stroke="${red}" stroke-width="5"/><path d="m${x-11} ${y-11} 22 22 m0-22-22 22" stroke="${red}" stroke-width="7" stroke-linecap="round"/>`;
const box = (x=116,y=122,w=120,h=96,open=false) => shape(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${orange}"/>${open ? `<path d="m${x} ${y} 18-23 h${w-36} l18 23 m-${w} 0 24 22 h${w-48} l24-22" fill="${cream}"/>` : `<path d="M${x} ${y+18} h${w} M${x+w/2} ${y} v${h}"/>`}`);
const apple = (x,y,s=1,fill=orange) => `<g transform="translate(${x} ${y}) scale(${s})">${shape(`<path d="M0 8 C-26-10-40 15-25 38 C-14 58-4 44 0 47 C8 44 18 55 28 35 C42 10 24-8 0 8Z" fill="${fill}"/><path d="M0 10 Q-5-6 4-15 M2-5 Q20-22 22-7 Q12 2 2-5" fill="${green}"/>`)}</g>`;
const ball = (x,y,r=24) => shape(`<circle cx="${x}" cy="${y}" r="${r}" fill="${yellow}"/><path d="M${x-r*.7} ${y-r*.7} Q${x+r} ${y} ${x} ${y+r} M${x} ${y-r} Q${x-r} ${y} ${x-r*.7} ${y+r*.7}" fill="none"/>`);
const clock = (x=180,y=98,hour=3) => shape(`<circle cx="${x}" cy="${y}" r="49" fill="white"/><path d="M${x} ${y-34}v6 M${x+34} ${y}h-6 M${x} ${y+34}v-6 M${x-34} ${y}h6 M${x} ${y}v-25 L${x+Math.sin(hour*Math.PI/6)*26} ${y-Math.cos(hour*Math.PI/6)*26}" fill="none"/>`);
const wrap = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><defs><marker id="arrow" markerWidth="20" markerHeight="20" refX="17" refY="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M1 1 19 10 1 19Z" fill="${navy}"/></marker></defs>${body}</svg>`;

const entries = new Map();
function add(ids, type, detail) { for (const id of ids.split(" ")) { if (entries.has(id)) throw new Error("duplicate mascot: " + id); entries.set(id, {type, detail}); } }
// Same picture for inflections; different meanings retain different scenes.
add("pausa preciso-de-uma-pausa", "image", "pausa");
add("carinho gostar sentir bem", "image", "carinho");
add("por-que quero-perguntar nao-entendi talvez", "image", "pergunta");
add("dizer contar quero-responder", "image", "falar");
add("ajudar preciso-de-ajuda", "image", "ajuda");
add("quer precisar", "image", "precisar");
add("colocar por", "image", "colocar");
add("pegar", "image", "pegar");
add("achar", "image", "achar");
add("ver assistir", "image", "ver");
add("saber conhecer", "image", "saber");
add("jogar", "image", "jogar");
add("pulou", "position", "jump");
add("virar", "image", "virar");
add("trabalho fez", "image", "trabalho");
add("conseguir melhor o-melhor", "image", "conseguir");
add("combinar", "image", "combinar");
add("cabe encaixa", "image", "encaixar");
add("sumiu", "image", "sumiu");
add("vovo-vovo", "image", "avos");
add("irmao-irma", "image", "irmaos");
add("guarda-roupa", "image", "guarda-roupa");
add("dor-leve", "image", "dor-leve");
add("dor dor-moderada", "image", "dor-moderada");
add("dor-forte", "image", "dor-forte");
add("dor-muito-forte", "image", "dor-muito-forte");
add("nenhuma-dor", "trend", "none");
add("tontura", "image", "tontura");
add("falta-de-ar", "image", "falta-de-ar");
add("coceira", "image", "coceira");
add("exame", "image", "exame");
add("alergia", "image", "alergia");
add("estou-com-medo", "image", "medo");
add("fale-mais-devagar", "image", "devagar");
add("pode-repetir outra-vez", "image", "repetir");
add("meu minha ter", "image", "meu");
add("mim me a-si-mesmo ser sou e-verbo", "image", "eu");
add("ruim mau", "image", "ruim");
add("de-nada oi ei", "image", "boas-vindas");
add("ficar-em-pe", "image", "passaro");
add("voce-mesmo ele-mesmo", "person", "other");
add("estar esta estou", "person", "here");
add("estao sao", "person", "plural");
add("era estava eram estavam", "person", "past");
add("vai foi foi-embora embora", "position", "away");
add("ter-que devera pedido", "person", "task");

add("o uma a", "quantity", "one");
add("os as todos todo tudo", "quantity", "all");
add("isto este isso aqui", "position", "here");
add("aquilo aquele ali la", "position", "there");
add("outro", "quantity", "other");
add("alguns algum varios muitos muito", "quantity", "many");
add("cada", "quantity", "each");
add("o-menos menos", "quantity", "less");
add("nenhum nenhum-dos-dois sem nunca", "quantity", "none");
add("o-mais", "quantity", "most");
add("poucos pouco um-pouco", "quantity", "few");
add("justo suficiente chega", "quantity", "enough");
add("os-dois ambos", "quantity", "both");
add("a-maioria", "quantity", "majority");
add("parte metade", "quantity", "half");
add("so apenas somente", "quantity", "only");
add("alem-disso tambem", "relation", "add");
add("sobrou", "quantity", "leftover");

add("bonito bom", "description", "good");
add("novo", "description", "new");
add("velho", "description", "old");
add("duro", "description", "hard");
add("profundo", "description", "deep");
add("raso", "description", "shallow");
add("estreito", "description", "narrow");
add("longo comprido", "description", "long");
add("torto", "description", "bent");
add("solto frouxo", "description", "loose");
add("apertado", "description", "tight");
add("aberto", "description", "open");
add("fechado", "description", "closed");
add("coberto", "description", "covered");
add("terminado pronto certo ja realmente de-verdade exatamente", "description", "done");
add("inteiro", "description", "whole");
add("medio", "description", "medium");
add("faltando", "description", "missing");
add("desligado", "description", "off");
add("ligado", "description", "on");

add("mesmo parecido", "relation", "same");
add("desigual oposto", "relation", "different");
add("separado afastado", "relation", "apart");
add("unido par com e", "relation", "together");
add("diagonal", "position", "diagonal");
add("do-avesso", "description", "insideout");
add("de-cabeca-para-baixo", "position", "upsidedown");
add("de-lado", "position", "sideways");
add("de", "relation", "from");
add("em", "position", "inside");
add("enquanto", "relation", "meanwhile");
add("entao porque", "relation", "sequence");
add("mas", "relation", "different");
add("ou", "relation", "or");
add("para", "relation", "give");
add("tao", "description", "long");

add("embaixo abaixo parte-de-baixo embaixo-de la-embaixo no-andar-de-baixo", "position", "below");
add("entre", "position", "between");
add("em-volta ao-redor", "position", "around");
add("frente para-frente em-direcao-a", "position", "forward");
add("ao-lado-de lado", "position", "beside");
add("para-baixo", "position", "down");
add("atraves", "position", "through");
add("do-outro-lado", "position", "otherside");
add("para-cima", "position", "up");
add("para-dentro", "position", "inward");
add("para-tras", "position", "backward");
add("centro meio", "position", "middle");
add("sobre por-cima topo", "position", "above");
add("fundo", "position", "bottom");
add("lado-de-fora", "position", "outside");
add("espaco", "position", "space");
add("de-volta", "position", "return");
add("canto", "position", "corner");

add("duas-vezes", "time", "twice");
add("vez", "time", "once");
add("quarto-ordinal", "order", "fourth");
add("proximo", "order", "next");
add("ordem", "order", "order");
add("comeco inicio", "order", "start");
add("nivel", "order", "level");
add("ainda", "time", "during");
add("ainda-nao quase", "time", "notyet");
add("sempre", "time", "always");
add("cedo", "time", "early");
add("atraso", "time", "late");
add("apos ate", "time", "after");
add("exceto", "quantity", "except");
add("ha-alguns-dias", "time", "days");
add("as-vezes", "time", "sometimes");
add("comecou-agora", "time", "now");
add("esta-melhorando", "trend", "better");
add("esta-piorando", "trend", "worse");

// Drawing functions are below. Every missing catalog id must be accounted for.
const missing = catalog.filter(item => !item.arasaacId);
for (const item of missing) if (!entries.has(item.id)) throw new Error("Missing semantic scene: " + item.id);
const unused = [...entries.keys()].filter(id => !missing.some(item => item.id === id));
if (unused.length) throw new Error("Unexpected mappings: " + unused.join(", "));

async function position(d) {
  const bird = (x,y,w=98,h=130) => mascot("passaro",x,y,w,h);
  if (d === "above") return box(80,151,150,76) + await bird(100,10,112,135);
  if (d === "below" || d === "bottom") return box(80,25,150,65) + await bird(105,108,105,135) + arrow(40,110,40,205);
  if (d === "between") return shape(`<rect x="12" y="85" width="48" height="135" rx="10" fill="${blue}"/><rect x="196" y="85" width="48" height="135" rx="10" fill="${orange}"/>`) + await bird(76,65,105,160);
  if (d === "beside") return box(133,93,104,120) + await bird(10,70,105,160);
  if (d === "inside" || d === "inward") return box(103,131,137,100,true) + await bird(130,68,83,128) + shape(`<path d="M103 168H240V231H103Z" fill="${orange}"/>`) + (d === "inward" ? arrow(45,90,120,132) : "");
  if (d === "outside") return box(15,128,106,101,true) + await bird(145,66,105,163);
  if (d === "middle") return await bird(4,114,70,110) + await bird(82,63,92,161) + await bird(180,114,70,110) + shape(`<path d="M78 230H178" stroke="${orange}" stroke-width="12" fill="none"/>`);
  if (d === "around") return box(82,113,105,89) + await bird(164,21,77,104) + `<path d="M215 175C250 255 8 247 27 130C32 95 59 71 100 70" fill="none" stroke="${navy}" stroke-width="9" marker-end="url(#arrow)"/>`;
  if (d === "through") return shape(`<path d="M96 213V91Q96 45 147 45Q198 45 198 91V213" fill="${cream}"/>`) + await bird(15,88,90,131) + arrow(62,146,238,146);
  if (d === "otherside") return shape(`<path d="M128 31V230" stroke-width="14" fill="none"/>`) + await bird(9,111,89,123) + ball(207,174,30) + arrow(160,77,234,77);
  if (d === "space") return await bird(4,92,91,141) + await bird(165,92,91,141) + `<path d="M104 136V199M152 136V199M104 168H152" stroke="${navy}" stroke-width="8" fill="none"/>`;
  if (d === "corner") return shape(`<path d="M142 27V220H239" stroke-width="14" fill="none"/>`) + await bird(154,110,84,108) + arrow(30,68,122,171);
  if (d === "upsidedown" || d === "sideways") return `<g transform="rotate(${d === "upsidedown" ? 180 : 90} 128 128)">${await bird(57,26,142,204)}</g>`;
  if (d === "here" || d === "there") return await bird(8,75,112,160) + apple(d === "here" ? 144 : 218,160,.8) + arrow(100,70,d === "here" ? 143 : 218,115);
  if (d === "jump") return await bird(44,8,152,194) + shape(`<path d="M35 239H220M63 215L79 191M187 215L173 191" fill="none"/>`) + arrow(220,178,220,84);
  if (d === "away") return await bird(16,74,108,155) + shape(`<path d="M201 48H244V232H201Z" fill="${cream}"/>`) + arrow(123,156,222,156);
  if (d === "return") return await bird(53,63,140,175) + `<path d="M203 91C206 7 36 17 37 101" fill="none" stroke="${navy}" stroke-width="10" marker-end="url(#arrow)"/>`;
  const routes = {
    up:[188,220,188,45], down:[188,45,188,220], forward:[120,111,235,111], backward:[232,111,118,111], diagonal:[119,218,232,57],
  };
  if (!routes[d]) throw new Error("Unknown position: " + d);
  return await bird(8,88,105,152) + arrow(...routes[d]);
}

async function quantity(d) {
  let body = await mascot("passaro",8,98,86,138);
  const one = (x,y,active=true) => apple(x,y,.61,active ? orange : cream);
  if (d === "one" || d === "only") return body + one(178,99) + shape(`<ellipse cx="178" cy="120" rx="49" ry="65" fill="none" stroke="${blue}"/>`);
  if (d === "half") return body + shape(`<circle cx="177" cy="125" r="60" fill="${cream}"/><path d="M177 65A60 60 0 0 0 177 185Z" fill="${orange}"/><path d="M177 65V185" stroke-dasharray="7 8"/>`);
  if (d === "both") return body + one(133,104) + one(214,104) + shape(`<path d="M108 171V186H239V171" fill="none"/>`);
  if (d === "none") return body + box(112,143,124,81,true) + cross(181,78);
  if (d === "other") return body + one(129,103,false) + one(216,103,true) + arrow(171,59,218,83);
  if (d === "less" || d === "most") return body + one(121,154) + [0,1,2,3,4].map((n)=>one(194+(n%2)*32,63+Math.floor(n/2)*47)).join("") + arrow(d === "less" ? 210 : 111,218,d === "less" ? 116 : 219,218);
  if (d === "enough") return body + shape(`<rect x="106" y="80" width="134" height="111" rx="12" fill="${cream}"/>`) + one(135,115) + one(174,115) + one(213,115) + check(188,48);
  if (d === "leftover") return body + box(102,122,90,105,true) + one(223,167) + arrow(183,66,224,132);
  const count = d === "few" ? 2 : 6;
  for (let n=0;n<count;n++) {
    const active = d === "majority" ? n<5 : d === "except" ? n<5 : true;
    body += one(120+(n%3)*48,75+Math.floor(n/3)*74,active);
    if (d === "except" && n === 5) body += cross(215,164);
  }
  if (d === "all" || d === "majority") body += shape(`<path d="M96 203V224H246V203" fill="none"/>`);
  if (d === "each") body += [120,168,216].map(x=>arrow(x,22,x,59)).join("");
  return body;
}

async function relation(d) {
  const pair = async (close=false) => await mascot("passaro",close?40:4,112,close?91:88,128) + await mascot("passaro",close?126:170,112,close?91:82,128);
  if (d === "same" || d === "different") return await mascot("passaro",8,93,100,146) + await mascot(d === "same" ? "passaro" : "gato",151,93,100,146) + shape(d === "same" ? `<path d="M115 62H151M115 82H151" fill="none" stroke-width="9"/>` : `<path d="M109 68H153M109 87H153M143 50L120 104" fill="none" stroke-width="8"/>`);
  if (d === "apart") return await pair() + arrow(112,91,29,91) + arrow(145,91,228,91);
  if (d === "together" || d === "add") return await pair(true) + shape(`<path d="M110 63H148M129 44V82" fill="none" stroke-width="10"/>`);
  if (d === "or") return await pair() + shape(`<path d="M128 27V62M128 62L48 99M128 62L210 99" fill="none" stroke-width="9"/>`);
  if (d === "from" || d === "give") return await mascot("passaro",5,99,90,140) + await mascot("gato",166,99,85,140) + ball(126,76,25) + arrow(d === "from" ? 164 : 92,114,d === "from" ? 92 : 164,114);
  if (d === "meanwhile") return await pair() + clock(128,64,3);
  if (d === "sequence") return await pair() + arrow(76,68,182,68);
  throw new Error("Unknown relation: " + d);
}

async function description(d) {
  const m = await mascot("passaro",6,92,88,140);
  if (d === "good" || d === "done") return await mascot("boas-vindas",24,35,169,206) + check(216,49);
  if (d === "new" || d === "old") return m + box(112,88,120,128) + (d === "new" ? shape(`<path d="m173 27 7 18 20 2-15 13 4 19-16-10-16 10 4-19-15-13 20-2Z" fill="${yellow}"/>`) : shape(`<path d="m136 114 30 21-15 22 35 31M119 181l18-8M207 116l-12 8" fill="none"/>`));
  if (d === "open" || d === "closed") return m + box(112,100,120,123,d === "open");
  if (d === "covered") return await mascot("passaro",64,27,130,175) + shape(`<path d="M38 136Q128 111 220 136V230H38Z" fill="${blue}"/><path d="M63 159l13 11m26-18 13 11m32-11 13 11m26-9 13 11" stroke="#97b9ec"/>`);
  if (d === "whole" || d === "missing") return m + shape(`<rect x="111" y="79" width="125" height="137" rx="8" fill="${yellow}"/>${d === "missing" ? `<path d="M171 77H238V146H202V112H171Z" fill="white" stroke-dasharray="7 6"/>` : `<path d="M173 80V215M111 147H234" fill="none"/>`}`);
  if (d === "on" || d === "off") return m + shape(`<path d="M147 147C105 80 139 44 180 44C222 44 250 87 215 137L208 158H151Z" fill="${d === "on" ? yellow : "#d9dfe4"}"/><path d="M156 172H206M160 184H202M172 199H190" fill="none"/>`) + (d === "on" ? shape(`<path d="M125 31l-13-13M180 23V7M230 33l14-14" fill="none"/>`) : cross(216,211));
  if (d === "deep" || d === "shallow") return m + shape(`<path d="M105 79H239V218H105Z" fill="#daedfb"/><path d="M106 ${d === "deep" ? 102 : 187}H238V218H106Z" fill="${blue}"/>`) + arrow(169,d === "deep" ? 112 : 190,169,209);
  if (d === "long" || d === "narrow" || d === "medium") return m + shape(`<rect x="112" y="${d === "narrow" ? 44 : 86}" width="${d === "narrow" ? 37 : 123}" height="${d === "narrow" ? 177 : d === "medium" ? 75 : 38}" rx="8" fill="${orange}"/>`) + (d === "narrow" ? arrow(185,110,185,200) : arrow(116,182,233,182));
  if (d === "hard") return m + shape(`<path d="M115 206L129 106L169 83L224 115L238 206Z" fill="#bbc3cd"/><path d="M144 145l25-14 24 33M161 192l-14-13" fill="none"/>`) + arrow(173,21,173,78);
  if (d === "bent") return m + shape(`<path d="M115 206L140 148L125 93L170 49L220 79" fill="none" stroke="${orange}" stroke-width="23"/>`);
  if (d === "loose" || d === "tight") return m + shape(`<rect x="128" y="92" width="86" height="115" rx="20" fill="${yellow}"/><ellipse cx="171" cy="145" rx="${d === "loose" ? 69 : 44}" ry="${d === "loose" ? 71 : 23}" fill="none" stroke="${blue}" stroke-width="12"/>`);
  if (d === "insideout") return m + shape(`<path d="M146 57L109 86L128 115L144 103V213H221V103L236 114L250 85L213 57L193 71L171 57Z" fill="${blue}"/><path d="M152 104V203M211 105V203M154 192H211" fill="none" stroke="${cream}" stroke-dasharray="7 6"/>`);
  throw new Error("Unknown description: " + d);
}

async function person(d) {
  if (d === "plural") return await mascot("passaro",20,60,102,164) + await mascot("passaro",137,60,102,164);
  if (d === "other") return await mascot("passaro",12,94,93,141) + await mascot("passaro",150,94,93,141) + arrow(85,51,187,95);
  if (d === "task") return await mascot("passaro",5,90,104,148) + shape(`<rect x="133" y="55" width="107" height="165" rx="11"/><rect x="160" y="45" width="53" height="24" rx="7" fill="${blue}"/><path d="m147 96 7 8 14-19m-21 48 7 8 14-19m-21 48 7 8 14-19M184 98H224M184 136H224M184 173H224" fill="none"/>`);
  if (d === "here") return await mascot("passaro",51,18,155,209) + shape(`<ellipse cx="128" cy="234" rx="77" ry="12" fill="none" stroke="${blue}"/>`);
  if (d === "past") return await mascot("passaro",67,45,135,183) + arrow(219,31,37,31) + shape(`<circle cx="38" cy="31" r="15" fill="${orange}"/>`);
  throw new Error("Unknown person: " + d);
}

async function time(d) {
  const m=await mascot("passaro",5,94,90,142);
  if (d === "days" || d === "sometimes" || d === "always") {
    let cal=shape(`<rect x="104" y="52" width="139" height="159" rx="11" fill="${cream}"/><path d="M104 87H243M133 38V66M214 38V66" fill="none"/>`);
    for(let n=0;n<9;n++) {
      const on=d === "always" || (d === "sometimes" ? n%3===0 : n<4);
      cal+=shape(`<circle cx="${129+(n%3)*44}" cy="${111+Math.floor(n/3)*39}" r="10" fill="${on?blue:"white"}"/>`);
    }
    return m+cal;
  }
  if (d === "once" || d === "twice") return m+shape(`<path d="M112 120C112 48 238 48 238 120C238 183 124 185 124 137" fill="none" stroke-width="9" marker-end="url(#arrow)"/>`) + ball(167,119,24) + (d === "twice" ? ball(222,210,16) : "");
  if (d === "notyet") return m+shape(`<path d="M113 126H239" fill="none" stroke-width="10"/><circle cx="164" cy="126" r="15" fill="${blue}"/><path d="M233 94V157" fill="none" stroke="${orange}" stroke-width="9"/>`) + clock(170,59,3);
  if (d === "early" || d === "late") return m+clock(177,121,d === "early" ? 6 : 11) + shape(d === "early" ? `<path d="M128 41Q177-19 228 41Z" fill="${yellow}"/><path d="M124 42H230"/>` : `<path d="M209 18Q159 17 162 65Q206 80 220 49Q181 55 209 18Z" fill="${blue}"/>`);
  if (d === "after") return m+clock(159,106,4)+arrow(138,202,232,202);
  if (d === "during" || d === "now") return m+clock(178,119,3)+(d === "now" ? arrow(99,35,162,77) : shape(`<path d="M121 205H237" stroke-width="10" fill="none"/>`));
  throw new Error("Unknown time: "+d);
}

async function order(d) {
  const m=await mascot("passaro",3,102,83,132);
  if(d === "level") return m+shape(`<path d="M101 228V181H144V132H188V82H236V228Z" fill="${blue}"/>`)+arrow(105,126,225,30);
  let body=m;
  for(let n=0;n<4;n++) {
    const x=111+n*38;
    body+=shape(`<rect x="${x-14}" y="107" width="28" height="52" rx="7" fill="${(d === "fourth"&&n===3)||(d === "start"&&n===0)||(d === "next"&&n===1) ? orange : cream}"/>`);
  }
  body+=arrow(101,205,239,205);
  if(d === "fourth") body+=arrow(225,43,225,94);
  if(d === "next") body+=arrow(148,43,148,94);
  if(d === "start") body+=arrow(110,43,110,94);
  return body;
}

async function trend(d) {
  if(d === "none") return await mascot("passaro",22,28,177,210) + check(215,55);
  const better=d === "better";
  return await mascot(better?"dor-leve":"dor-forte",7,61,115,171) + shape(`<rect x="143" y="124" width="22" height="96" rx="4" fill="${better?cream:orange}"/><rect x="181" y="84" width="22" height="136" rx="4" fill="${better?cream:orange}"/><rect x="219" y="39" width="22" height="181" rx="4" fill="${better?cream:orange}"/>`) + (better ? arrow(226,27,130,148) : arrow(130,148,226,27));
}

// Small code-native teaching diagrams complement the supplied textured character art.
async function teachingScene(d) {
  if(d === "eu") return await mascot("passaro",53,14,151,221)+arrow(224,105,136,135);
  if(d === "meu") return await mascot("passaro",7,61,123,173)+ball(175,146,43)+arrow(162,65,97,118);
  if(d === "saber") return await mascot("passaro",7,83,115,151)+shape(`<path d="M141 131C110 90 128 34 177 34C225 34 249 82 218 123L208 150H151Z" fill="${yellow}"/><path d="M154 166H205M162 181H196M174 21V5M125 31L112 17M226 31L242 17" fill="none"/>`);
  if(d === "combinar" || d === "encaixar") return await mascot("passaro",5,88,87,145)+shape(`<path d="M106 99H147V116Q147 136 165 136Q183 136 183 116V99H232V215H106Z" fill="${orange}"/><path d="M128 27H206V90H183V108Q183 127 165 127Q147 127 147 108V90H128Z" fill="${blue}"/>`)+arrow(237,35,237,84);
  if(d === "sumiu") return await mascot("passaro",5,88,91,145)+box(111,130,129,99,true)+shape(`<circle cx="175" cy="68" r="37" fill="none" stroke-dasharray="7 9"/>`);
  if(d === "guarda-roupa") return await mascot("passaro",0,104,87,131)+shape(`<rect x="102" y="35" width="135" height="197" rx="8" fill="${blue}"/><path d="M102 35L160 55V222L102 232Z" fill="${cream}"/><path d="M166 72H225M186 77Q204 86 186 101L166 116H223L201 102V89M129 139V161" fill="none"/><path d="M171 157H225V179H171ZM171 189H225V211H171Z" fill="${orange}"/>`);
  if(d === "repetir") return await mascot("falar",4,45,192,195)+`<path d="M230 119C254 24 115 6 109 71" fill="none" stroke="${navy}" stroke-width="10" marker-end="url(#arrow)"/>`;
  if(d === "devagar") return await mascot("falar",3,6,190,195)+shape(`<ellipse cx="189" cy="216" rx="43" ry="25" fill="${green}"/><circle cx="239" cy="219" r="10" fill="${green}"/><path d="M161 235v9m41-9v9M171 204l16 20 22-21" fill="none"/>`);
  if(d === "ruim") return await mascot("ops",19,35,172,202)+cross(219,49);
  if(d === "categorias") return await mascot("passaro",0,87,102,151)+shape(`<path d="M100 87H149L163 104H242V229H100Z" fill="${yellow}"/><rect x="114" y="126" width="49" height="44" rx="5" fill="${blue}"/><rect x="177" y="126" width="49" height="44" rx="5" fill="${orange}"/><rect x="114" y="182" width="49" height="31" rx="5" fill="${green}"/><rect x="177" y="182" width="49" height="31" rx="5" fill="#bca4dc"/>`);
  throw new Error("Missing illustration or teaching scene: "+d);
}

const renderers={position,quantity,relation,description,person,time,order,trend};
const previousManifest = await fs.readFile(path.join(directory,"manifest.json"),"utf8").then(JSON.parse,()=>({items:[]}));
const manifest=[];
const diagrams=new Map();
for(const item of missing) {
  const {type,detail}=entries.get(item.id);
  let file;
  if(type === "image" && await fs.stat(path.join(directory,detail+".webp")).then(()=>true,()=>false)) {
    file=detail+".webp";
  } else {
    const concept=type+":"+detail;
    file=diagrams.get(concept);
    if(!file) {
      const body=type === "image" ? await teachingScene(detail) : await renderers[type](detail);
      file=item.id+".svg";
      diagrams.set(concept,file);
      await fs.writeFile(path.join(directory,file),wrap(body));
    }
  }
  manifest.push({id:item.id,label:item.label,category:item.category,imageUrl:"/mascotes/"+file,concept:detail,presentation:file.endsWith(".webp")?"illustration":"teaching-diagram"});
}
await fs.writeFile(path.join(directory,"categorias.svg"),wrap(await teachingScene("categorias")));
await fs.writeFile(path.join(directory,"conectores.svg"),wrap(await relation("together")));
await fs.writeFile(path.join(root,"src/data/mascot-pictograms.generated.json"),JSON.stringify(manifest,null,2)+"\n");
await fs.writeFile(path.join(directory,"manifest.json"),JSON.stringify({total:manifest.length,items:manifest},null,2)+"\n");
const used=new Set(manifest.map(item=>item.imageUrl));
for(const item of previousManifest.items) {
  if(/^\/mascotes\/[a-z0-9-]+\.svg$/.test(item.imageUrl) && !used.has(item.imageUrl)) {
    await fs.unlink(path.join(directory,path.basename(item.imageUrl))).catch(error=>{if(error.code!=="ENOENT")throw error;});
  }
}
const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
const groups=Map.groupBy(manifest,item=>item.category);
const gallery=[...groups].map(([category,items])=>`<section><h2>${escape(category)}</h2><div class="grid">${items.map(item=>`<figure data-concept="${escape(item.concept)}"><img src="${item.imageUrl.replace("/mascotes/", "")}" alt="${escape(item.label)}" width="160" height="160" loading="lazy"><figcaption>${escape(item.label)}</figcaption></figure>`).join("")}</div></section>`).join("");
await fs.writeFile(path.join(directory,"galeria.html"),`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pictogramas dos mascotes · Comunica</title><style>*{box-sizing:border-box}body{font-family:system-ui,sans-serif;margin:auto;padding:28px;max-width:1320px;background:#faf8f2;color:#173b60}h1{font-size:32px}p{line-height:1.6;max-width:820px}h2{margin-top:44px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px}figure{margin:0;background:white;border:1px solid #e7dfd4;border-radius:18px;padding:12px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:12px}img{max-width:100%;height:150px;object-fit:contain}figcaption{font-size:17px;font-weight:650;text-align:center}</style><h1>Pictogramas dos mascotes</h1><p>${manifest.length} cartões que estavam sem figura. Variações do mesmo conceito compartilham imagens; as legendas e a fala originais foram preservadas. Os termos de posição, quantidade, tempo e ligação usam cenas de apoio com objetos, setas e comparações.</p>${gallery}</html>`);
console.log(JSON.stringify({covered:manifest.length,illustrations:manifest.filter(item=>item.presentation==="illustration").length,diagrams:manifest.filter(item=>item.presentation!=="illustration").length}));
