/** Generate the original Digo vector pictogram family, preserving verified ARASAAC
 * illustrations as a prominent, attributed visual where they already exist.
 * New conceptual illustrations are design proposals, not clinically validated.
 * Run: node scripts/generate-digo-art.cjs
 */
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const icons = require("lucide-react");
const root = path.join(__dirname,"..");
const catalog = require("../src/data/board-catalog.generated.json");
const home = require("../src/data/digo-pictograms.json");
// Essential words outside the catalog use official ARASAAC pictograms instead of a shared icon.
const coreArasaac = require("./pictogram-sources/core-arasaac.json");
// Scenes drawn for each concept; preferred over a generic icon that several words would share.
const scenes = new Map(require("../src/data/mascot-pictograms.generated.json").map(item=>[item.id,item.imageUrl]));
const directory = path.join(root,"public/pictograms/digo-generated");
fs.mkdirSync(directory,{recursive:true});
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const slug = s=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const navy="#172c42", blue="#2556b5", gold="#ffca45", coral="#fb643d", purple="#883bb6";
// Native vector versions of the two Digo mascots: distinctive yellow/cobalt palette.
const chick = '<g stroke-linecap="round" stroke-linejoin="round"><path d="M16 45q-8-25 13-30q23-3 33 13q9 13 1 29q-9 15-26 13Q12 67 16 45" fill="'+gold+'"/><path d="M34 17Q23 4 34 5q5 0 7 10Q43-1 51 5q6 6-6 15" fill="'+coral+'"/><ellipse cx="39" cy="32" rx="9" ry="11" fill="#fff"/><ellipse cx="57" cy="34" rx="8" ry="10" fill="#fff"/><circle cx="42" cy="34" r="4.5" fill="'+navy+'"/><circle cx="60" cy="35" r="4.5" fill="'+navy+'"/><path d="M48 41l15 4-13 8z" fill="'+coral+'"/><path d="M29 39q-19 3-13 19q14 8 27-10z" fill="'+blue+'"/><path d="M20 48q8-5 15-5m-13 12q10-4 13-7" stroke="#91b6ed" stroke-width="2" fill="none"/><path d="M35 67v10m15-9v9M26 79l9-3 7 4m0-1 8-3 9 3" stroke="'+coral+'" stroke-width="4" fill="none"/></g>';
const cat = '<g stroke-linecap="round" stroke-linejoin="round"><path d="M16 29L16 5l23 13L62 5l3 27q10 10 4 24Q62 72 41 73q-24-1-31-17-6-15 6-27" fill="'+gold+'"/><path d="M16 5l23 13Q14 39 12 50Q5 35 16 29z" fill="'+blue+'"/><path d="M21 13l13 10-13 7zM58 14L47 24l13 7z" fill="'+coral+'"/><ellipse cx="29" cy="39" rx="10" ry="11" fill="#fff"/><ellipse cx="52" cy="39" rx="10" ry="11" fill="#fff"/><circle cx="32" cy="40" r="5" fill="'+navy+'"/><circle cx="54" cy="40" r="5" fill="'+navy+'"/><path d="M35 51q5-5 11 0l-6 6z" fill="'+coral+'"/><path d="M40 57q-6 7-12 1m12-1q6 7 12 1M12 52L3 48m10 9L3 58m64-6 9-4m-8 9 9 1" fill="none" stroke="'+navy+'" stroke-width="2.5"/></g>';
const groups = {
 Heart:"gosto gostar gostei carinho amar amor feliz prefiro gosto-de",
 HandHeart:"dar ajudar ajuda preciso precisar preciso-de-ajuda por-favor obrigado-obrigada",
 Hand:"mao tocar pare parar nao-toque-em-mim",
 UserRound:"eu mim me meu minha a-si-mesmo ele-mesmo voce-mesmo ser sou estar estou seja tu voce seu sua",
 UsersRound:"eles elas nos voces pessoas familia amigos irmao-irma vovo-vovo papai mamae pai mae",
 Baby:"bebe crianca", MessageCircle:"dizer falar conversar contar oi ola ei de-nada quero-responder e-voce",
 MessageCircleQuestionMark:"como por-que quero-perguntar nao-entendi pode-repetir quanto",
 Volume2:"ouvir fale-mais-devagar", Ear:"ouvido", Eye:"ver olhar assistir olho",
 Footprints:"andar ir vir vai foi vou foi-embora embora de-volta voltar sapato",
 Brain:"saber conhecer pensar eu-acho entender", Search:"achar encontrar buscar procurar",
 HandHelping:"ter tenho conseguir pegar colocar por cabe encaixa combinar fazer faco fez trabalho trabalhar",
 HeartHandshake:"preciso-de-uma-pausa de-nada", DoorOpen:"abrir aberto", DoorClosed:"fechar fechado",
 GlassWater:"agua beber sede com-sede", Coffee:"cafe cha cafe-da-manha", CupSoda:"suco refrigerante vitamina",
 Milk:"leite iogurte queijo", Apple:"comer maca alimentos frutas", Utensils:"almoco jantar refeicoes fome com-fome",
 Sandwich:"pao lanche", CookingPot:"arroz feijao macarrao cozinha", Egg:"ovo", Drumstick:"frango carne", Banana:"banana",
 Grape:"uva", Carrot:"cenoura", Soup:"abobora", Cherry:"manga melancia tomate",
 Toilet:"banheiro", Bath:"banho", ShowerHead:"lavar-as-maos", 
 BedDouble:"cama dormir descansar cansado descanso", Pause:"pausa preciso-de-uma-pausa",
 Gamepad2:"jogar videogame jogos brincar", Puzzle:"quebra-cabeca encaixa", Dices:"domino cartas",
 Volleyball:"bola futebol volei", Blocks:"blocos criar montar", ToyBrick:"boneca carrinho brinquedos",
 Music:"musica cantar", Guitar:"violao", Music2:"dancar", Waves:"natacao praia", PersonStanding:"ficar-em-pe",
 Bike:"bicicleta", Bus:"onibus", Car:"carro", TrainFront:"trem",
 School:"escola professor sala-de-aula", NotebookPen:"caderno", Pencil:"lapis desenhar", BookOpen:"ler livro",
 House:"casa", Armchair:"sala cadeira almofada", Bed:"quarto", Warehouse:"armario guarda-roupa",
 TreePine:"jardim parque arvore", Flower2:"flor", ShoppingCart:"mercado", Route:"rua caminho", Sun:"sol", CloudRain:"chuva",
 Smartphone:"celular", Backpack:"mochila", Glasses:"oculos", KeyRound:"chave", Shirt:"camiseta trocar-de-roupa",
 Scissors:"cortar", Clock:"agora hoje tempo comecou-agora cedo tarde vez atraso", CalendarDays:"ontem amanha ha-alguns-dias",
 History:"antes passado era estava estavam eram", CalendarClock:"depois apos proximo enquanto entao",
 Repeat:"de-novo outra-vez sempre", AlarmClock:"ainda ainda-nao esperar", Ban:"nunca nenhum exceto sem nao-quero nao-gostei",
 Check:"certo realmente exatamente pronto terminado sim fim de-verdade", X:"nao errado ruim mau", BadgeCheck:"bom melhor o-melhor",
 Sparkles:"novo bonito animado", Hourglass:"velho lento devagar", Timer:"rapido",
 Dumbbell:"forte pesado", Feather:"leve fraco", Mountain:"dificil", ThumbsUp:"facil bem gostei", ThumbsDown:"nao-gostei",
 LockOpen:"solto frouxo", LockKeyhole:"apertado", Power:"ligado desligado", CircleCheck:"inteiro", CircleMinus:"faltando sobrou sumiu",
 ThermometerSun:"quente febre", ThermometerSnowflake:"frio",
 Smile:"feliz calmo escovar-os-dentes", Frown:"triste preocupado", Angry:"bravo com-raiva", Annoyed:"assustado medo estou-com-medo nao-me-sinto-seguro",
 HeartPulse:"dor com-dor dor-leve dor-forte dor-moderada dor-muito-forte nenhuma-dor",
 Stethoscope:"medico enfermeiro consulta", Hospital:"hospital", Pill:"medicamento", ClipboardPlus:"receita exame",
 ShieldAlert:"alergia socorro seguranca-pessoal", Siren:"preciso-de-ajuda quero-sair", Wind:"falta-de-ar tosse",
 CircleHelp:"talvez", Circle:"circulo", Square:"quadrado", Triangle:"triangulo",
 Equal:"igual mesmo", EqualApproximately:"parecido", EqualNot:"desigual diferente", ArrowLeftRight:"oposto separado afastado",
 Link2:"unido junto juntos com", Unlink:"sem", MoveDiagonal:"diagonal", RotateCcw:"do-avesso virar",
 ArrowDownUp:"de-cabeca-para-baixo", RotateCw:"de-lado", Copy:"par os-dois ambos",
 Plus:"mais alem-disso tambem", Minus:"menos o-menos", ChartPie:"parte metade a-maioria", ListChecks:"todos todo tudo cada",
 ListPlus:"pedido ordem", ListOrdered:"nivel primeiro segundo terceiro quarto-ordinal ultimo",
 CircleDot:"so apenas somente algum uma um", Ellipsis:"alguns poucos muitos varios muito pouco um-pouco suficiente chega justo quase",
 MoveHorizontal:"longo comprido curto estreito largo grosso fino", MoveVertical:"alto baixo profundo raso",
 Scale:"medio", Box:"cheio vazio duro coberto inteiro", Spline:"torto",
 MapPin:"lugar espaco canto aqui ali la", ArrowUp:"em-cima acima para-cima sobre por-cima topo",
 ArrowDown:"embaixo abaixo para-baixo fundo la-embaixo embaixo-de parte-de-baixo no-andar-de-baixo",
 ArrowRight:"direita frente na-frente para-frente a-frente em-direcao-a atraves",
 ArrowLeft:"esquerda atras para-tras do-outro-lado", Scan:"centro meio dentro para-dentro entre",
 Move:"fora lado-de-fora lado ao-lado-de em-volta ao-redor perto longe",
 CornerDownRight:"para a de em", GitBranch:"ou mas porque", Link:"e e-verbo as os o tao",
 ArrowRightFromLine:"comeco inicio comecar", CircleStop:"terminar parar fim", Paintbrush:"cores pintura",
 Activity:"sentir sintomas", Zap:"dor ferimento", HandCoins:"quero querer quer",
};
const semantic = new Map();
for (const [icon, list] of Object.entries(groups)) for (const id of list.split(" ")) if (id) semantic.set(id,icon);
const numberNames=["zero","um","dois","tres","quatro","cinco","seis","sete","oito","nove","dez"];
const ordinal={"primeiro":"1º","segundo":"2º","terceiro":"3º","quarto-ordinal":"4º","duas-vezes":"2×"};
const colors={preto:"#252525",rosa:"#f4a6ca",branco:"#fff",roxo:"#883bb6",verde:"#34ab6b",amarelo:gold,azul:blue,laranja:coral,cinza:"#969ca8",vermelho:"#e83f51"};
const categoryIcon={"Verbos de Ação":"HandHelping","Verbos Ajudantes":"UserRound","Descrição":"Shapes","Apontar e Quantidade":"ListFilter","Conectores":"Link2","Lugar e posição":"MapPin","Tempo e modo":"Clock","Números, ordem e fases":"ListOrdered","Sentimentos":"Smile","Pessoas":"UsersRound","Pronomes":"UserRound","Ações":"HandHelping","Perguntas":"CircleHelp","Descritores":"Shapes"};
const diagram = (item) => {
 const id=item.id;
 const markers={
  "em-cima":[90,17],"acima":[90,17],"sobre":[90,17],"por-cima":[90,17],"topo":[90,17],
  "embaixo":[90,109],"embaixo-de":[90,109],"abaixo":[90,109],"fundo":[90,109],"la-embaixo":[90,109],"parte-de-baixo":[90,109],"no-andar-de-baixo":[90,109],
  "na-frente":[112,94],"frente":[112,94],"a-frente":[112,94],"atras":[57,34],"esquerda":[25,67],"direita":[143,67],
  "dentro":[90,66],"centro":[90,66],"meio":[90,66],"fora":[142,102],"lado-de-fora":[142,102],
  "lado":[140,65],"ao-lado-de":[140,65],"perto":[113,65],"longe":[22,17],"aqui":[72,115],"ali":[130,94],"la":[135,17],"canto":[120,40],
 };
 if(markers[id]){
   const [x,y]=markers[id];
   return '<rect x="60" y="38" width="61" height="58" rx="9" fill="#fff2c9" stroke="'+navy+'" stroke-width="4"/><circle cx="'+x+'" cy="'+y+'" r="12" fill="'+purple+'" stroke="white" stroke-width="3"/>';
 }
 if(["entre","em-volta","ao-redor","atraves","do-outro-lado"].includes(id)){
  const rect='<rect x="48" y="35" width="30" height="50" rx="6" fill="'+gold+'" stroke="'+navy+'" stroke-width="3"/><rect x="112" y="35" width="30" height="50" rx="6" fill="'+gold+'" stroke="'+navy+'" stroke-width="3"/>';
  if(id==="entre")return rect+'<circle cx="95" cy="59" r="13" fill="'+purple+'"/>';
  return '<ellipse cx="92" cy="62" rx="48" ry="39" fill="none" stroke="'+purple+'" stroke-width="5" stroke-dasharray="8 5"/><rect x="72" y="42" width="40" height="40" rx="7" fill="'+gold+'" stroke="'+navy+'" stroke-width="3"/><path d="M35 62H146l-13 -10m13 10-13 10" fill="none" stroke="'+navy+'" stroke-width="5"/>';
 }
 const quantities={"alguns":3,"algum":1,"varios":6,"muitos":9,"muito":9,"poucos":2,"pouco":2,"um-pouco":2,"nenhum":0,"nenhum-dos-dois":0,"ambos":2,"os-dois":2,"todos":9,"todo":9,"cada":4};
 if(Object.hasOwn(quantities,id)){
  return Array.from({length:9},(_,i)=>'<circle cx="'+(54+i%3*31)+'" cy="'+(23+Math.floor(i/3)*30)+'" r="11" fill="'+(i<quantities[id]?purple:"#eee7df")+'" stroke="'+(i<quantities[id]?navy:"#c1bdb7")+'" stroke-width="2"/>').join("");
 }
 if(["medio","longo","comprido","curto","estreito","largo","grosso","fino","alto","baixo","profundo","raso","grande","pequeno"].includes(id)){
   const big=["longo","comprido","largo","grosso","alto","profundo","grande"].includes(id);
   const vertical=["alto","baixo","profundo","raso"].includes(id);
   const a=vertical?[24,big?88:36]:[big?82:35,26];
   return '<rect x="40" y="24" width="'+a[0]+'" height="'+a[1]+'" rx="5" fill="'+purple+'" stroke="'+navy+'" stroke-width="3"/><rect x="96" y="72" width="38" height="24" rx="5" fill="'+gold+'" stroke="'+navy+'" stroke-width="3"/>';
 }
 if(["cheio","vazio","suficiente","metade","faltando"].includes(id)){
   const fill=id==="vazio"?0:id==="metade"?38:id==="faltando"?24:65;
   return '<path d="M50 18h78l-10 86H60z" fill="#fff" stroke="'+navy+'" stroke-width="4"/><path d="M60 '+(100-fill)+'h58l-6 '+fill+'H66z" fill="#75c4ef"/>';
 }
 return "";
};
function vector(item) {
 const id=item.id, concept=slug(item.label), key=semantic.has(id)?id:concept;
 const iconName=semantic.get(key)||categoryIcon[item.category]||"Shapes";
 let drawing="";
 const number=numberNames.indexOf(concept);
 const source=item.arasaacId && [coreArasaac[id]?path.join(__dirname,"pictogram-sources"):path.join(root,"public/pictograms")].map(dir=>path.join(dir,item.arasaacId+".png")).find(file=>fs.existsSync(file));
 if(source) {
   const original=fs.readFileSync(source).toString("base64");
   drawing='<image x="15" y="6" width="111" height="111" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,'+original+'"/>';
 } else if(number>=0 || ordinal[id] || ["a","e","o","as","os","e-verbo"].includes(id)){
   drawing='<text x="81" y="92" font-size="74" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" fill="'+purple+'">'+esc(number>=0?number:ordinal[id]||item.label)+'</text>';
 } else if(colors[concept]) {
   drawing='<rect x="35" y="10" width="88" height="88" rx="22" fill="'+colors[concept]+'" stroke="'+navy+'" stroke-width="3"/>';
 } else if (diagram(item)) {
   drawing=diagram(item);
 } else {
   const Icon=icons[iconName]||icons.Shapes;
   const svg=renderToStaticMarkup(React.createElement(Icon,{size:93,strokeWidth:2.1,color:navy,fill:"#ffdc80"}));
   drawing='<g transform="translate(44 6)">'+svg+'</g>';
   // For grammatical and highly abstract concepts, use a concise keyword as an
   // additional cue, rather than imply that a generic shape alone communicates it.
   if(!semantic.has(key) || ["Conectores","Verbos Ajudantes","Descrição","Apontar e Quantidade","Igual, diferentes e junto","Tempo e modo","Lugar e posição"].includes(item.category)){
     const txt=item.label.length>18?item.label.slice(0,17)+"…":item.label;
     drawing+='<rect x="39" y="100" width="110" height="23" rx="10" fill="#f3e5ff"/><text x="94" y="116" font-size="'+(txt.length>13?9:12)+'" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" fill="'+navy+'">'+esc(txt)+'</text>';
   }
 }
 const mascot=(id.length%2?chick:cat);
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 152 132" role="img"><title>'+esc(item.label)+'</title>'+(item.arasaacId?'<desc>Pictograma ARASAAC de Sergio Palao, Governo de Aragão, CC BY-NC-SA 4.0; composição com mascote Digo.</desc>':'')+drawing+'<g transform="translate(1 78) scale(.62)" stroke="none">'+mascot+'</g></svg>';
}
const words=new Map(catalog.map(item=>[item.id,item]));
const knownLabels=new Set(catalog.map(item=>item.label));
for(const item of home) {
 if(!words.has(item.id))words.set(item.id,item);
 knownLabels.add(item.label);
}
const code=fs.readFileSync(path.join(root,"src/data/coreVocabulary.ts"),"utf8");
const portions=[code.slice(code.indexOf("const grammar ="),code.indexOf("export const tones")),code.slice(code.indexOf("const groups:"),code.indexOf("groups.Alimentos"))];
for(const portion of portions) for(const match of portion.matchAll(/"([^"\n]*\|[^"\n]*)"/g)) for(const label of match[1].split("|")){
 if(knownLabels.has(label)||label==="O quê")continue;
 const id="core-"+slug(label);
 if(!words.has(id))words.set(id,{id,label,category:"Vocabulário essencial",arasaacId:coreArasaac[id]});
}
const manifest={};
for(const item of words.values()){
 const existing=home.find(x=>x.id===item.id && x.imageUrl?.startsWith("/pictograms/digo/"));
 if(existing)continue;
 if(!/^[a-z0-9-]+$/.test(item.id))throw Error("invalid id "+item.id);
 const url="/pictograms/digo-generated/"+item.id+".svg";
 const svg=vector(item), file=path.join(root,"public"+url);
 if(scenes.has(item.id) && svg.includes('class="lucide ')){
  fs.rmSync(file,{force:true});
  manifest[item.id]=scenes.get(item.id);
  continue;
 }
 fs.writeFileSync(file,svg);
 manifest[item.id]=url;
}
fs.writeFileSync(path.join(root,"src/data/digo-generated-art.json"),JSON.stringify(manifest,null,2)+"\n");
console.log("Digo vector pictograms:",Object.keys(manifest).length);
