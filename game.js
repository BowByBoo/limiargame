'use strict';
/*
  LIMIAR — RPG do Castelo · núcleo legado integrado à Build 8.2.5 (catálogo de habilidades unificado)
  Jogo local, sem dependências externas e sem arquivos de imagem.
  As criaturas, portais, partículas e efeitos são tipografia, CSS e DOM procedural.
*/

const SAVE_KEY = 'limiar-rpg-save-v7';
const LEGACY_SAVE_KEYS = ['limiar-rpg-save-v6','limiar-rpg-save-v5','limiar-rpg-save-v4','limiar-guardioes-save-v3','limiar-guardioes-save-v2','limiar-guardioes-save-v1'];
const SkillCatalog = window.LimiarSkills;
if (!SkillCatalog) throw new Error('LIMIAR: skills.js precisa ser carregado antes de game.js.');

const MOVES = {
  pancada:{name:'Investida',type:'Neutro',power:12,accuracy:98,note:'Um avanço direto.',fx:'impact'},
  broto:{name:'Broto Veloz',type:'Natureza',power:17,accuracy:96,note:'Um chicote de folhas.',fx:'vine'},
  raiz:{name:'Raiz Prende',type:'Natureza',power:21,accuracy:88,note:'Raízes rompem o solo.',fx:'root',status:{id:'slow',name:'Enraizado',chance:.35}},
  fotossintese:{name:'Pulso Verde',type:'Natureza',power:25,accuracy:84,note:'Energia vital concentrada.',fx:'bloom'},
  brilho:{name:'Clarão',type:'Luz',power:18,accuracy:97,note:'Um clarão que cega.',fx:'flare'},
  prisma:{name:'Lança Prisma',type:'Luz',power:25,accuracy:88,note:'Luz condensada em lança.',fx:'prism'},
  alvorada:{name:'Alvorada',type:'Luz',power:30,accuracy:78,note:'Um raio luminoso raro.',fx:'sun'},
  esporo:{name:'Esporos',type:'Veneno',power:18,accuracy:95,note:'Uma nuvem de esporos.',fx:'mist'},
  toxina:{name:'Toxina Ácida',type:'Veneno',power:25,accuracy:88,note:'Uma gota corrosiva.',fx:'acid',status:{id:'poison',name:'Envenenado',chance:.3}},
  miasma:{name:'Miasma',type:'Veneno',power:29,accuracy:82,note:'Névoa densa e nociva.',fx:'mist',status:{id:'poison',name:'Envenenado',chance:.42}},
  brasa:{name:'Brasa',type:'Fogo',power:18,accuracy:97,note:'Uma chama precisa.',fx:'ember'},
  labareda:{name:'Labareda',type:'Fogo',power:25,accuracy:88,note:'Uma língua de fogo.',fx:'flame',status:{id:'burn',name:'Em chamas',chance:.28}},
  erupcao:{name:'Erupção',type:'Fogo',power:31,accuracy:79,note:'Calor vulcânico bruto.',fx:'eruption'},
  faisca:{name:'Faísca',type:'Elétrico',power:18,accuracy:97,note:'Uma descarga rápida.',fx:'spark'},
  trovao:{name:'Trovão',type:'Elétrico',power:27,accuracy:84,note:'Um arco de energia.',fx:'lightning',status:{id:'shock',name:'Atordoado',chance:.18}},
  sobrecarga:{name:'Sobrecarga',type:'Elétrico',power:32,accuracy:77,note:'Energia no limite.',fx:'overload'},
  metal:{name:'Lâmina de Aço',type:'Metal',power:19,accuracy:96,note:'Um corte metálico.',fx:'steel'},
  engrenagem:{name:'Engrenagem',type:'Metal',power:26,accuracy:87,note:'Uma rotação esmagadora.',fx:'gear'},
  ancoragem:{name:'Ancoragem',type:'Metal',power:30,accuracy:81,note:'Impacto pesado.',fx:'slam',status:{id:'fracture',name:'Armadura partida',chance:.22}},
  onda:{name:'Jato d’Água',type:'Água',power:18,accuracy:97,note:'Um jato concentrado.',fx:'wave'},
  mare:{name:'Maré Alta',type:'Água',power:26,accuracy:88,note:'Uma onda crescente.',fx:'tide'},
  abismo:{name:'Abismo Azul',type:'Água',power:31,accuracy:80,note:'Pressão das profundezas.',fx:'abyss'},
  sombra:{name:'Véu Sombrio',type:'Sombra',power:19,accuracy:95,note:'Uma onda de escuridão.',fx:'shade'},
  eclipse:{name:'Eclipse',type:'Sombra',power:29,accuracy:83,note:'A luz desaparece.',fx:'eclipse',status:{id:'weaken',name:' enfraquecido',chance:.25}},
  noite:{name:'Noite Sem Lua',type:'Sombra',power:33,accuracy:76,note:'Um golpe vindo do breu.',fx:'void'},
  pedregulho:{name:'Pedregulho',type:'Terra',power:18,accuracy:97,note:'Uma pedra arremessada.',fx:'stone'},
  tremor:{name:'Tremor',type:'Terra',power:26,accuracy:88,note:'O solo se rompe.',fx:'quake'},
  avalanche:{name:'Avalanche',type:'Terra',power:31,accuracy:80,note:'Uma queda de rochas.',fx:'avalanche'}
};

const BASE_SPECIES = [
  { id:'brotling', name:'Brotling', icon:'🌱', type:'Natureza', desc:'Um pequeno guardião que brota onde a floresta ainda guarda magia.', base:{hp:35,atk:12,def:11,spd:12}, moves:['pancada','broto','raiz','fotossintese'] },
  { id:'cervafolha', name:'Cervafolha', icon:'🦌', type:'Natureza', desc:'Seus chifres florescem quando sente uma presença amigável.', base:{hp:42,atk:14,def:13,spd:15}, moves:['pancada','broto','raiz','fotossintese'] },
  { id:'lumifox', name:'Lumifox', icon:'🦊', type:'Luz', desc:'Uma raposa luminosa que deixa rastros brilhantes na grama.', base:{hp:32,atk:15,def:9,spd:19}, moves:['pancada','brilho','prisma','alvorada'] },
  { id:'aurin', name:'Aurin', icon:'🪽', type:'Luz', desc:'Pequeno espírito alado que protege as clareiras silenciosas.', base:{hp:36,atk:13,def:12,spd:17}, moves:['pancada','brilho','prisma','alvorada'] },
  { id:'toximel', name:'Toximel', icon:'🍄', type:'Veneno', desc:'Um fungo ambulante que confunde predadores com esporos coloridos.', base:{hp:38,atk:16,def:11,spd:10}, moves:['pancada','esporo','toxina','miasma'] },
  { id:'lodoa', name:'Lodoa', icon:'🫧', type:'Veneno', desc:'Uma criatura gelatinosa que se esconde sob a água escura.', base:{hp:44,atk:13,def:14,spd:8}, moves:['pancada','esporo','toxina','miasma'] },
  { id:'voltaro', name:'Voltaro', icon:'⚡', type:'Elétrico', desc:'Corre pelas pedras e acumula eletricidade nas penas.', base:{hp:34,atk:17,def:10,spd:19}, moves:['pancada','faisca','trovao','sobrecarga'] },
  { id:'raiacervo', name:'Raiacervo', icon:'🫎', type:'Elétrico', desc:'Um cervo raro que atrai tempestades para os picos.', base:{hp:43,atk:16,def:13,spd:14}, moves:['pancada','faisca','trovao','sobrecarga'] },
  { id:'ferrun', name:'Ferrun', icon:'⚙️', type:'Metal', desc:'Um autômato antigo que despertou com o som dos portais.', base:{hp:43,atk:14,def:18,spd:8}, moves:['pancada','metal','engrenagem','ancoragem'] },
  { id:'engrenho', name:'Engrenho', icon:'🪲', type:'Metal', desc:'Besouro blindado que carrega fragmentos de máquinas esquecidas.', base:{hp:39,atk:16,def:16,spd:11}, moves:['pancada','metal','engrenagem','ancoragem'] },
  { id:'brasalto', name:'Brasalto', icon:'🐲', type:'Fogo', desc:'Um pequeno draco vulcânico de temperamento intenso.', base:{hp:39,atk:19,def:12,spd:12}, moves:['pancada','brasa','labareda','erupcao'] },
  { id:'cinzorro', name:'Cinzorro', icon:'🦊', type:'Fogo', desc:'Uma raposa de cinzas que se aquece nas fendas da montanha.', base:{hp:34,atk:18,def:10,spd:18}, moves:['pancada','brasa','labareda','erupcao'] },
  { id:'mareu', name:'Maréu', icon:'🐟', type:'Água', desc:'Um peixe curioso que salta entre poças deixadas pela maré.', base:{hp:38,atk:14,def:12,spd:15}, moves:['pancada','onda','mare','abismo'] },
  { id:'conchilo', name:'Conchilo', icon:'🐚', type:'Água', desc:'Carrega uma concha resistente que vibra com as ondas.', base:{hp:47,atk:12,def:18,spd:7}, moves:['pancada','onda','mare','abismo'] },
  { id:'coralume', name:'Coralume', icon:'🪸', type:'Água', desc:'Um coral vivo que brilha suavemente no fundo do recife.', base:{hp:41,atk:17,def:14,spd:11}, moves:['pancada','onda','mare','abismo'] },
  { id:'prismalga', name:'Prismalga', icon:'🪼', type:'Luz', desc:'Uma alga flutuante que refrata a luz em muitas cores.', base:{hp:33,atk:16,def:10,spd:18}, moves:['pancada','brilho','prisma','alvorada'] },
  { id:'umbryn', name:'Umbryn', icon:'🦇', type:'Sombra', desc:'Um guardião noturno que vive nas falésias onde o sol não chega.', base:{hp:36,atk:19,def:11,spd:17}, moves:['pancada','sombra','eclipse','noite'] },
  { id:'velario', name:'Velário', icon:'🕯️', type:'Sombra', desc:'Uma chama escura que parece lembrar de um mundo antigo.', base:{hp:42,atk:16,def:14,spd:10}, moves:['pancada','sombra','eclipse','noite'] },
  { id:'dunarr', name:'Dunarr', icon:'🦂', type:'Terra', desc:'Escorpião de areia que se enterra antes de cada tempestade.', base:{hp:39,atk:18,def:14,spd:13}, moves:['pancada','pedregulho','tremor','avalanche'] },
  { id:'areiox', name:'Areiox', icon:'🐍', type:'Terra', desc:'Uma serpente veloz que desliza sobre dunas de vidro.', base:{hp:34,atk:17,def:11,spd:20}, moves:['pancada','pedregulho','tremor','avalanche'] },
  { id:'floracacto', name:'Floracacto', icon:'🌵', type:'Natureza', desc:'Floresce apenas durante alguns minutos ao amanhecer.', base:{hp:42,atk:15,def:16,spd:8}, moves:['pancada','broto','raiz','fotossintese'] },
  { id:'miragem', name:'Miragem', icon:'🦎', type:'Luz', desc:'Um lagarto ilusório que se mistura ao calor do horizonte.', base:{hp:33,atk:15,def:11,spd:20}, moves:['pancada','brilho','prisma','alvorada'] },
  { id:'solarin', name:'Solarin', icon:'☀️', type:'Fogo', desc:'Um pequeno espírito solar que dorme nas ruínas antigas.', base:{hp:39,atk:19,def:12,spd:13}, moves:['pancada','brasa','labareda','erupcao'] },
  { id:'escarabeu', name:'Escarabeu', icon:'🪲', type:'Metal', desc:'Um escaravelho de metal dourado que guarda relíquias.', base:{hp:46,atk:15,def:18,spd:8}, moves:['pancada','metal','engrenagem','ancoragem'] }
];;

const REGIONS = [
  { id:'vale', name:'Vale Esmeralda', icon:'♧', color:'#81b891', difficulty:1, tagline:'Onde a vida desperta', desc:'Uma região de florestas antigas, pântanos cobertos de névoa e clareiras que nunca perdem a luz. Ideal para os primeiros passos de um guardião.', biomes:[
    { id:'bosque', name:'Bosque Antigo', icon:'🌲', backdrop:'linear-gradient(135deg,#294b42,#172e31)', desc:'Árvores colossais escondem trilhas e pequenos guardiões de folhas.', species:['brotling','cervafolha'] },
    { id:'clareira', name:'Clareira Lunar', icon:'🌙', backdrop:'linear-gradient(135deg,#4b5265,#283748)', desc:'A luz da lua permanece mesmo durante o dia. Criaturas luminosas se reúnem aqui.', species:['lumifox','aurin'] },
    { id:'pantano', name:'Pântano Murmúrio', icon:'☘', backdrop:'linear-gradient(135deg,#394a42,#202d36)', desc:'Águas paradas e fungos brilhantes anunciam a presença de criaturas venenosas.', species:['toximel','lodoa'] }
  ]},
  { id:'montanhas', name:'Montanhas Cinzentas', icon:'⛰', color:'#b2a58c', difficulty:2, tagline:'A força desafia a altura', desc:'Picos cortados por tempestades, minas sem moradores e uma cratera que ainda respira calor. As criaturas daqui são mais resistentes.', biomes:[
    { id:'cume', name:'Cume Fulgurante', icon:'⚡', backdrop:'linear-gradient(135deg,#4b5360,#25333d)', desc:'Raios percorrem os cumes e despertam criaturas carregadas de energia.', species:['voltaro','raiacervo'] },
    { id:'mina', name:'Mina Abandonada', icon:'⚙️', backdrop:'linear-gradient(135deg,#4e4e4a,#242f36)', desc:'Túneis antigos ainda guardam autômatos e insetos de armadura metálica.', species:['ferrun','engrenho'] },
    { id:'cratera', name:'Cratera Rubra', icon:'♨', backdrop:'linear-gradient(135deg,#70473b,#302a2a)', desc:'Rochas aquecidas e rios de lava formam o lar de criaturas flamejantes.', species:['brasalto','cinzorro'] }
  ]},
  { id:'costa', name:'Costa Abissal', icon:'≈', color:'#7caeca', difficulty:2, tagline:'O que dorme sob as ondas', desc:'Praias de maré inquieta, recifes cintilantes e falésias que escondem passagens para o fundo do mundo.', biomes:[
    { id:'praia', name:'Praia das Marés', icon:'🌊', backdrop:'linear-gradient(135deg,#315e72,#1d3746)', desc:'Pequenas criaturas acompanham a subida e a descida das marés.', species:['mareu','conchilo'] },
    { id:'recife', name:'Recife Prismático', icon:'🪸', backdrop:'linear-gradient(135deg,#3c6870,#27374a)', desc:'Corais vivos e algas brilhantes formam um labirinto submerso.', species:['coralume','prismalga'] },
    { id:'falésias', name:'Falésias Negras', icon:'☾', backdrop:'linear-gradient(135deg,#434352,#202b3a)', desc:'O vento uiva entre rochas escuras onde vivem criaturas da sombra.', species:['umbryn','velario'] }
  ]},
  { id:'deserto', name:'Deserto de Vidro', icon:'◇', color:'#d2a779', difficulty:3, tagline:'O calor revela segredos', desc:'Dunas que cantam ao vento, um oásis improvável e ruínas de uma civilização que conhecia os portais antes de todos.', biomes:[
    { id:'dunas', name:'Dunas Cantantes', icon:'⌁', backdrop:'linear-gradient(135deg,#725b43,#39343a)', desc:'A areia se move como água e revela rastros de criaturas velozes.', species:['dunarr','areiox'] },
    { id:'oasis', name:'Oásis Esquecido', icon:'🌵', backdrop:'linear-gradient(135deg,#4b6950,#293e41)', desc:'Um jardim escondido resiste ao deserto e abriga formas raras de vida.', species:['floracacto','miragem'] },
    { id:'ruinas', name:'Ruínas do Sol', icon:'▤', backdrop:'linear-gradient(135deg,#796044,#37323a)', desc:'Templos partidos guardam espíritos solares e escaravelhos de metal.', species:['solarin','escarabeu'] }
  ]}
];;

const EVOLUTION_DATA = {
  brotling:{id:'bastion-bloom',name:'Bastiflora',icon:'🌿',epithet:'Sentinela da Seiva',desc:'Uma couraça de madeira viva envolve seu coração de âmbar.'},
  cervafolha:{id:'cervalume',name:'Cervalume',icon:'🦌',epithet:'Cervo das Sete Estações',desc:'Seus galhos metálicos florescem com luz esmeralda.'},
  lumifox:{id:'heliorun',name:'Heliorun',icon:'🦊',epithet:'Raposa do Farol Celeste',desc:'Caudas prismáticas acendem caminhos no nevoeiro.'},
  aurin:{id:'seraforge',name:'Seraforge',icon:'🪽',epithet:'Arconte das Alturas',desc:'As asas se tornam lâminas de luz e engrenagens.'},
  toximel:{id:'mycoryx',name:'Micoríx',icon:'🍄',epithet:'Oráculo Micelial',desc:'Uma coroa de fungos armazena toxinas ancestrais.'},
  lodoa:{id:'acidra',name:'Acidra',icon:'🫧',epithet:'Matriz Cáustica',desc:'Sua forma fluida envolve um núcleo alquímico.'},
  voltaro:{id:'tempestrix',name:'Tempestrix',icon:'⚡',epithet:'Falcão da Tormenta',desc:'Um reator de nuvens pulsa sob suas penas.'},
  raiacervo:{id:'fulgacervo',name:'Fulgacervo',icon:'🫎',epithet:'Regente do Trovão',desc:'Chifres condutores convocam tempestades inteiras.'},
  ferrun:{id:'ferrorex',name:'Ferrorex',icon:'⚙️',epithet:'Titã de Bronze',desc:'Seu corpo desperta como uma máquina de guerra antiga.'},
  engrenho:{id:'mecacorno',name:'Mecacorno',icon:'🪲',epithet:'Bastião de Engrenagens',desc:'Placas mecânicas formam uma fortaleza ambulante.'},
  brasalto:{id:'dracofornalha',name:'Dracofornalha',icon:'🐉',epithet:'Dragão da Fornalha',desc:'Um segundo coração incandescente alimenta suas chamas.'},
  cinzorro:{id:'cinzafauce',name:'Cinzafauce',icon:'🦊',epithet:'Raposa da Brasa Eterna',desc:'Cinzas orbitam seu corpo como uma cauda de cometa.'},
  mareu:{id:'abissauro',name:'Abissauro',icon:'🐟',epithet:'Guardião da Fossa',desc:'Escamas abissais refletem estrelas submersas.'},
  conchilo:{id:'conchord',name:'Conchord',icon:'🐚',epithet:'Baluarte das Marés',desc:'Sua concha se abre como um órgão de pressão.'},
  coralume:{id:'coralith',name:'Coralith',icon:'🪸',epithet:'Catedral Viva',desc:'Corais cristalinos crescem como uma armadura sagrada.'},
  prismalga:{id:'prismanta',name:'Prismanta',icon:'🪼',epithet:'Véu das Profundezas',desc:'Um manto de luz refratada distorce o espaço ao redor.'},
  umbryn:{id:'noctilume',name:'Noctilume',icon:'🦇',epithet:'Arauto do Eclipse',desc:'As asas absorvem luz e a devolvem em estrelas frias.'},
  velario:{id:'velarion',name:'Velarion',icon:'🕯️',epithet:'Chama do Último Véu',desc:'Uma chama negra arde dentro de um relicário antigo.'},
  dunarr:{id:'escorpedra',name:'Escorpedra',icon:'🦂',epithet:'Carrasco das Dunas',desc:'Carapaça vitrificada canaliza o calor do deserto.'},
  areiox:{id:'areivórtice',name:'Areivórtice',icon:'🐍',epithet:'Serpe do Vidro',desc:'Seu corpo serpentino corta a areia como uma lâmina.'},
  floracacto:{id:'cactúria',name:'Cactúria',icon:'🌵',epithet:'Rainha do Oásis',desc:'Flores de cobre florescem em espinhos dourados.'},
  miragem:{id:'miragênix',name:'Miragênix',icon:'🦎',epithet:'Fantasma do Meio-Dia',desc:'Sua pele refrata o calor e multiplica sua imagem.'},
  solarin:{id:'solarcano',name:'Solarcano',icon:'☀️',epithet:'Ídolo da Aurora',desc:'Um sol em miniatura gira no centro de seu peito.'},
  escarabeu:{id:'escarabral',name:'Escarabral',icon:'🪲',epithet:'Arsenal Dourado',desc:'Relíquias antigas formam uma armadura quase impenetrável.'}
};
const EVOLVED_SPECIES = BASE_SPECIES.map(base => {
  const ev = EVOLUTION_DATA[base.id];
  const factor = 1.3;
  return {...base,id:ev.id,name:ev.name,icon:ev.icon,desc:ev.desc,evolvedFrom:base.id,epithet:ev.epithet,base:{hp:Math.round(base.base.hp*factor),atk:Math.round(base.base.atk*factor),def:Math.round(base.base.def*factor),spd:Math.round(base.base.spd*factor)}};
});
const SPECIES = [...BASE_SPECIES,...EVOLVED_SPECIES];
const SPECIES_BY_ID = new Map(SPECIES.map(s => [s.id,s]));

// Duas classes jogáveis. As aparências e efeitos do herói são desenhados por código.
const HERO_CLASSES = {
  'magic-tanker':{id:'magic-tanker',name:'Magic Tanker',title:'Guardião Arcano',icon:'✧',type:'Luz',accent:'#a99af0',visualClass:'warrior',base:{hp:128,atk:19,def:20,spd:9},growth:{hp:9.2,atk:1.9,def:1.85,spd:.75},maxEnergy:72,energyRegen:1.55,damageReduction:.12,healingBonus:1,critChance:.095,stats:'VIGOR · DEFESA',passive:'BASTIÃO ARCANO',passiveEffect:'−12% DANO RECEBIDO'},
  'archer-healer':{id:'archer-healer',name:'Archer Healer',title:'Atiradora de Suporte',icon:'➶',type:'Natureza',accent:'#8cbd8f',visualClass:'archer',base:{hp:98,atk:22,def:12,spd:16},growth:{hp:7.5,atk:2.25,def:1.2,spd:1.65},maxEnergy:70,energyRegen:1.2,damageReduction:0,healingBonus:1.15,critChance:.16,stats:'DANO · SUPORTE',passive:'DISCIPLINA VITAL',passiveEffect:'+15% EFICÁCIA DE CURA'}
};
const HERO_PROFILES = Object.fromEntries(Object.values(HERO_CLASSES).map(c=>[
  `class-${c.id}`,{id:`class-${c.id}`,name:c.name,icon:c.icon,type:c.type,moves:SkillCatalog.forClass(c.id).map(skill=>skill.id),base:c.base,isHeroProfile:true}
]));
// Compatibilidade temporária com o antigo renderer de batalha por turnos:
// as propriedades legadas são projetadas do catálogo único, nunca definidas em paralelo.
for (const classId of Object.keys(HERO_CLASSES)) {
  for (const skill of SkillCatalog.forClass(classId)) MOVES[skill.id] = SkillCatalog.toLegacyMove(skill);
}


const TYPE_ADVANTAGE = {
  Natureza:['Água','Terra'],Fogo:['Natureza','Metal'],Água:['Fogo','Terra'],Terra:['Elétrico','Fogo'],Elétrico:['Água'],Metal:['Luz','Veneno'],Luz:['Sombra','Veneno'],Sombra:['Luz','Natureza'],Veneno:['Natureza']
};
const TYPE_WEAKNESS = {
  Natureza:['Fogo','Veneno'],Fogo:['Água','Terra'],Água:['Natureza','Elétrico'],Terra:['Água','Natureza'],Elétrico:['Terra','Metal'],Metal:['Fogo','Elétrico'],Luz:['Metal'],Sombra:['Luz'],Veneno:['Metal','Terra']
};
const REGION_BOSSES = {
  vale:{name:'A Raiz-Mestra',title:'Coração da Floresta Mecânica',species:'cervafolha',level:5,icon:'♧'},
  montanhas:{name:'O Colosso de Fuligem',title:'Senhor das Forjas Altas',species:'ferrun',level:8,icon:'⚙'},
  costa:{name:'A Dama do Abismo',title:'Oráculo das Marés Mortas',species:'coralume',level:11,icon:'≈'},
  deserto:{name:'O Rei de Vidro',title:'Último Soberano do Sol',species:'escarabeu',level:14,icon:'◇'}
};
const $ = (selector,root=document) => root.querySelector(selector);
const rand = (min,max) => Math.floor(Math.random()*(max-min+1))+min;
const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const escapeAttr = value => String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const wait = ms => new Promise(resolve => window.setTimeout(resolve,ms));
const getSpecies = id => SPECIES_BY_ID.get(id) || HERO_PROFILES[id] || BASE_SPECIES[0];
const getRegion = id => REGIONS.find(r => r.id===id) || REGIONS[0];
const getBiome = (regionId,biomeId) => getRegion(regionId).biomes.find(b => b.id===biomeId) || getRegion(regionId).biomes[0];
const hpRatio = mon => mon.maxHp ? clamp(mon.hp/mon.maxHp,0,1) : 0;
const pct = mon => Math.round(hpRatio(mon)*100);
const xpNeeded = level => 30 + level*16;
const typeClass = type => `type-${(type||'neutro').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}`;
const typeColor = type => ({Natureza:'#90c69b',Luz:'#f0d88f',Veneno:'#c49ccf',Fogo:'#e88c68',Elétrico:'#e7d16e',Metal:'#bdcbd0','Água':'#8ec3e5',Sombra:'#b9aedb',Terra:'#d5ad7d',Neutro:'#d5c5a2'}[type]||'#d5c5a2');

function createMonster(speciesId,level=3,hpOverride=null) {
  const species=getSpecies(speciesId), b=species.base;
  const maxHp=Math.round(b.hp+level*3.4);
  return {uid:uid(),speciesId,level,xp:0,maxHp,hp:hpOverride==null?maxHp:clamp(hpOverride,1,maxHp),atk:Math.round(b.atk+level*1.2),def:Math.round(b.def+level*1.1),spd:Math.round(b.spd+level*1.15),status:null};
}
function createHero(classId,name,level=1){
  const normalizedClass=SkillCatalog.normalizeClassId(classId),c=HERO_CLASSES[normalizedClass]||HERO_CLASSES['magic-tanker'],lv=Math.max(1,Number(level)||1);
  const maxHp=Math.round(c.base.hp+lv*c.growth.hp);
  return {uid:uid(),isHero:true,name:String(name||'Jogador').trim().slice(0,18),classId:normalizedClass,speciesId:`class-${c.id}`,level:lv,xp:0,maxHp,hp:maxHp,atk:Math.round(c.base.atk+lv*c.growth.atk),def:Math.round(c.base.def+lv*c.growth.def),spd:Math.round(c.base.spd+lv*c.growth.spd),energy:c.maxEnergy,maxEnergy:c.maxEnergy,healingBonus:c.healingBonus||1,damageReduction:c.damageReduction||0,critChance:c.critChance||.085,status:null,guardTurns:0};
}
function normalizeHero(hero){
  const classId=SkillCatalog.normalizeClassId(hero.classId);
  const migrated=classId!==hero.classId;
  const fresh=createHero(classId,hero.name||'Jogador',hero.level||1);
  const oldMaxHp=Math.max(1,Number(hero.maxHp)||fresh.maxHp),oldMaxEnergy=Math.max(1,Number(hero.maxEnergy)||fresh.maxEnergy);
  const hpRatio=clamp(Number(hero.hp??oldMaxHp)/oldMaxHp,0,1),energyRatio=clamp(Number(hero.energy??oldMaxEnergy)/oldMaxEnergy,0,1);
  const maxHp=migrated?fresh.maxHp:Math.max(1,Number(hero.maxHp)||fresh.maxHp);
  const maxEnergy=migrated?fresh.maxEnergy:(Number(hero.maxEnergy)||fresh.maxEnergy);
  return {...fresh,...hero,classId,speciesId:`class-${classId}`,isHero:true,name:(String(hero.name||'').trim().toLowerCase()==='viajante'?'Jogador':String(hero.name||'Jogador').trim().replace(/\s+/g,' ').slice(0,18)||'Jogador'),uid:hero.uid||uid(),
    maxHp,hp:migrated?Math.round(maxHp*hpRatio):clamp(Number(hero.hp??maxHp),0,maxHp),
    atk:migrated?fresh.atk:(Number(hero.atk)||fresh.atk),def:migrated?fresh.def:(Number(hero.def)||fresh.def),spd:migrated?fresh.spd:(Number(hero.spd)||fresh.spd),
    maxEnergy,energy:migrated?Math.round(maxEnergy*energyRatio):clamp(Number(hero.energy??maxEnergy),0,maxEnergy),
    healingBonus:fresh.healingBonus,damageReduction:fresh.damageReduction,critChance:fresh.critChance};
}
function initialState(){
  return {version:7,started:false,view:'starter',hero:null,creationClass:'magic-tanker',creationName:'',gold:120,items:{potions:4,ethers:3},wins:0,discovered:[],journal:[],chosenRegion:null,chosenBiome:null,battle:null,regionWins:{vale:0,montanhas:0,costa:0,deserto:0},defeatedBosses:[],worldProgress:{openedChests:[],interactions:0},exploration:{positions:{},defeated:{},snapshots:{}},sound:false,settings:{screenShake:true},explorations:0,lastScene:'castle'};
}
function loadState(){
  try{
    let saved=null;
    for(const key of [SAVE_KEY,...LEGACY_SAVE_KEYS]){const raw=localStorage.getItem(key);if(raw){saved=JSON.parse(raw);break;}}
    if(!saved)return initialState();
    const base=initialState();
    const merged={...base,...saved,version:7,items:{...base.items,...(saved.items||{})},regionWins:{...base.regionWins,...(saved.regionWins||{})},settings:{...base.settings,...(saved.settings||{})}};
    merged.settings.screenShake=merged.settings.screenShake!==false;
    merged.creationClass=SkillCatalog.normalizeClassId(merged.creationClass);
    // Saves from the creature-collection prototype migrate into a class-based hero.
    if(!merged.hero&&Array.isArray(saved.party)&&saved.party.length){
      const old=saved.party.find(m=>m.uid===saved.activeId)||saved.party[0];
      const oldType=getSpecies(old.speciesId).type;
      const classId=oldType==='Fogo'||oldType==='Metal'?'warrior':oldType==='Elétrico'||oldType==='Luz'?'archer':'mage';
      merged.hero=createHero(classId,saved.playerName||merged.creationName||'Jogador',Math.max(1,Number(old.level)||5));
      const ratio=old.maxHp?clamp((Number(old.hp)||old.maxHp)/old.maxHp,.25,1):1;
      merged.hero.hp=Math.round(merged.hero.maxHp*ratio);
      merged.gold=Math.max(0,Number(saved.gold)||base.gold);
    }else if(merged.hero){const legacyName=String(merged.hero.name||'').trim().toLowerCase()==='viajante';merged.hero=normalizeHero(legacyName&&String(merged.creationName||'').trim().length>=2?{...merged.hero,name:merged.creationName}:merged.hero);}
    merged.items.potions=Math.max(0,Number(merged.items.potions)||0);
    merged.items.ethers=Math.max(0,Number(merged.items.ethers)||0);
    if(!Array.isArray(merged.discovered))merged.discovered=[];
    if(!Array.isArray(merged.journal))merged.journal=[];
    if(!Array.isArray(merged.defeatedBosses))merged.defeatedBosses=[];
    merged.discovered=merged.discovered.filter(id=>SPECIES_BY_ID.has(id));
    delete merged.party;delete merged.storage;delete merged.activeId;delete merged.captures;
    delete merged.items.nets;delete merged.items.bait;
    merged.started=!!merged.hero;
    if(merged.view==='battle'){merged.view=merged.chosenBiome?'biome':'castle';merged.battle=null;}
    if(merged.view==='team')merged.view='character';
    if(!['starter','castle','region','biome','character','bestiary','workshop'].includes(merged.view))merged.view='castle';
    if(!merged.started)merged.view='starter';
    return merged;
  }catch(err){console.warn('Save inválido; começando uma nova jornada.',err);return initialState();}
}
let state=loadState();
let audioContext=null;
let lastRenderedView = null;
let modalReturnFocus = null;
let pauseReturnFocus = null;
let pauseMenuOpen = false;
let pauseMenuPage = 'main';

function saveState(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(state));const light=$('.save-light');if(light)light.style.background='#78b8ac';}catch(err){console.warn('Falha ao salvar progresso.',err);}}
function journal(message,icon='✦'){const d=new Date();state.journal.unshift({message,icon,time:d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})});state.journal=state.journal.slice(0,10);}
function toast(message,kind=''){const root=$('#toast-root');if(!root)return;const node=document.createElement('div');node.className=`toast ${kind}`;node.textContent=message;root.appendChild(node);window.setTimeout(()=>node.remove(),3200);}
function playSound(kind='tap'){
  if(!state.sound)return;
  try{
    const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return;
    audioContext=audioContext||new AudioCtx();if(audioContext.state==='suspended')audioContext.resume();
    const ctx=audioContext,now=ctx.currentTime;
    const presets={tap:[[560,.055,.07,'sine']],hit:[[110,.12,.18,'triangle'],[70,.08,.12,'sine']],critical:[[85,.16,.28,'sawtooth'],[640,.12,.13,'triangle']],finisher:[[58,.23,.42,'sawtooth'],[920,.12,.22,'sine'],[340,.18,.18,'triangle']],potion:[[430,.11,.14,'sine'],[660,.18,.11,'sine'],[880,.24,.1,'sine']],evolve:[[260,.12,.13,'sine'],[390,.16,.14,'triangle'],[560,.22,.11,'sine'],[820,.32,.1,'sine']]};
    (presets[kind]||presets.tap).forEach(([freq,dur,gain,type],i)=>{const osc=ctx.createOscillator(),g=ctx.createGain();osc.type=type;osc.frequency.setValueAtTime(freq,now+i*.055);g.gain.setValueAtTime(.0001,now+i*.055);g.gain.exponentialRampToValueAtTime(gain,now+i*.055+.012);g.gain.exponentialRampToValueAtTime(.0001,now+i*.055+dur);osc.connect(g);g.connect(ctx.destination);osc.start(now+i*.055);osc.stop(now+i*.055+dur+.02);});
  }catch(_){/* áudio procedural é opcional */}
}
function activeMonster(){return state.hero||null;}
function monsterName(mon){return mon?.isHero?mon.name:getSpecies(mon?.speciesId).name;}
function heroClass(){return HERO_CLASSES[state.hero?.classId]||HERO_CLASSES['magic-tanker'];}
function heroSkills(){return SkillCatalog.forClass(heroClass().id).map(skill=>({...skill,...SkillCatalog.toLegacyMove(skill)}));}
function addDiscovered(id){if(!state.discovered.includes(id))state.discovered.push(id);}
function monsterToken(speciesOrMon,size=''){
  const species=speciesOrMon.speciesId?getSpecies(speciesOrMon.speciesId):(speciesOrMon.id?speciesOrMon:getSpecies('brotling'));
  if(species.id==='brotling'&&species.icon!=='?')return `<span class="creature-token ${size} ${typeClass(species.type)} brotling-token" title="Brotling" role="img" aria-label="Brotling, criatura vegetal"><i class="bt-leaf bt-leaf-a"></i><i class="bt-leaf bt-leaf-b"></i><i class="bt-leaf bt-leaf-c"></i><i class="bt-stem"></i><i class="bt-body"></i><i class="bt-root bt-root-a"></i><i class="bt-root bt-root-b"></i><i class="bt-arm bt-arm-a"></i><i class="bt-arm bt-arm-b"></i><i class="bt-core"></i><i class="bt-eye bt-eye-a"></i><i class="bt-eye bt-eye-b"></i></span>`;
  return `<span class="creature-token ${size} ${typeClass(species.type)}" title="${species.name}">${species.icon}</span>`;
}
function healthBar(mon,enemy=false){return `<div class="health-panel"><div class="health-top"><span>${enemy?'VIGOR DO INIMIGO':'SEU VIGOR'}</span><span>${mon.hp} / ${mon.maxHp}</span></div><div class="health-track ${enemy?'enemy':''}"><span style="width:${pct(mon)}%"></span></div><div class="health-sub">${pct(mon)}% · ${mon.isHero?HERO_CLASSES[mon.classId].name:getSpecies(mon.speciesId).type}</div>${mon.isHero?`<div class="energy-track"><span style="width:${Math.round(mon.energy/mon.maxEnergy*100)}%"></span></div><div class="energy-label">FOCO ${mon.energy}/${mon.maxEnergy}</div>`:''}</div>`;}
function addLog(message){if(!state.battle)return;state.battle.logs.push(message);state.battle.logs=state.battle.logs.slice(-4);}

// Keyboard navigation is spatial (gamepad-like), while Tab/Shift+Tab remain native.
const FOCUSABLE_SELECTOR='button:not([disabled]), input:not([disabled]):not([type="file"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]';
const KEY_GROUP_SELECTOR='.modal-panel,.pause-panel,.class-choices,.portal-stage,.region-routes,.move-grid,.combat-utilities,.result-actions,.shop-items,.castle-actions,.main-nav,.hud-actions';
function isEditableTarget(el){return !!el&&((el.matches&&el.matches('input,textarea,select,[contenteditable="true"]'))||el.isContentEditable);}
function visibleFocusable(root=document){return [...root.querySelectorAll(FOCUSABLE_SELECTOR)].filter(el=>el.getClientRects().length&&!el.closest('[hidden]')&&!el.closest('[aria-hidden="true"]'));}
function focusSignature(el){
  if(!el||!el.matches||!el.matches(FOCUSABLE_SELECTOR)||!el.closest('#app'))return null;
  const attrs={id:el.id||'',action:el.dataset.action||'',target:el.dataset.target||'',item:el.dataset.id||'',kind:el.dataset.kind||'',text:(el.textContent||'').replace(/\s+/g,' ').trim()};
  const same=visibleFocusable($('#app')).filter(node=>node.id===attrs.id&&(node.dataset.action||'')===attrs.action&&(node.dataset.target||'')===attrs.target&&(node.dataset.id||'')===attrs.item&&(node.dataset.kind||'')===attrs.kind&&(node.textContent||'').replace(/\s+/g,' ').trim()===attrs.text);
  attrs.occurrence=Math.max(0,same.indexOf(el));
  return attrs;
}
function findFocusSignature(sig){
  if(!sig)return null;
  const identity=visibleFocusable($('#app')).filter(node=>node.id===sig.id&&(node.dataset.action||'')===sig.action&&(node.dataset.target||'')===sig.target&&(node.dataset.id||'')===sig.item&&(node.dataset.kind||'')===sig.kind);
  if(identity.length===1)return identity[0];
  const same=identity.filter(node=>(node.textContent||'').replace(/\s+/g,' ').trim()===sig.text);
  return same[sig.occurrence]||same[0]||identity[sig.occurrence]||identity[0]||null;
}
function firstVisible(selector){return [...document.querySelectorAll(selector)].find(el=>el.getClientRects().length&&!el.disabled)||null;}
function defaultFocusTarget(){
  if(state.view==='battle'){
    if(state.battle?.outcome)return firstVisible('.result-actions button:not([disabled])')||$('#stage');
    if(!state.battle?.busy)return firstVisible('.move-button:not([disabled])')||firstVisible('.combat-utilities button:not([disabled])')||$('#stage');
    return $('#stage');
  }
  const byView={
    starter:'#character-name',
    castle:'.portal-gate:not([disabled])',
    region:'.biome-route:not([disabled]), [data-action="boss"]:not([disabled])',
    biome:'[data-action="encounter"]:not([disabled])',
    character:'.character-rest:not([disabled])',
    bestiary:'#dex-search',
    workshop:'.shop-item button:not([disabled])'
  };
  return firstVisible(byView[state.view]||'')||firstVisible('.nav-button.active:not([disabled])')||$('#stage');
}
function focusControl(el){
  if(!el)return;
  try{el.focus({preventScroll:true});}catch(_){el.focus();}
  if(el.closest('.stage')&&typeof el.scrollIntoView==='function')el.scrollIntoView({block:'nearest',inline:'nearest'});
}
function renderApp(){
  const root=$('#app');
  const viewChanged=lastRenderedView!==state.view;
  const savedFocus=viewChanged?null:focusSignature(document.activeElement);
  const battle=state.view==='battle';root.className=`app-shell ${battle?'is-battle':''}`;
  root.innerHTML=`<header class="topbar">
    <div class="brand-lockup"><div class="brand-sigil"><span>✦</span></div><div><div class="brand-name">LIMIAR</div><div class="brand-subtitle">RPG · FANTASIA STEAMPUNK</div></div></div>
    <div class="hud-resources"><div class="resource" title="Fragmentos de bronze"><span class="resource-glyph"><span>◈</span></span><strong>${state.gold}</strong></div><div class="resource" title="Poções"><span class="resource-glyph"><span>✚</span></span><strong>${state.items.potions}</strong></div><div class="resource" title="Éter"><span class="resource-glyph"><span>✧</span></span><strong>${state.items.ethers}</strong></div></div>
    <div class="hud-actions"><button class="hud-button" data-action="sound" title="Som ${state.sound?'ligado':'desligado'}" aria-label="Alternar som" aria-keyshortcuts="M">${state.sound?'♫':'♪'}</button><button class="hud-button" data-action="fullscreen" title="Tela cheia" aria-label="Tela cheia" aria-keyshortcuts="F">⛶</button></div>
  </header>
  <main class="stage" id="stage" tabindex="-1" aria-label="Área principal do jogo">${renderScene()}</main>
  <footer class="bottom-bar"><div class="bottom-quote"><span>✦</span><span class="keyboard-legend">SETAS / WASD MOVER <i>·</i> ENTER CONFIRMAR <i>·</i> ESC VOLTAR</span></div><nav class="main-nav" aria-label="Navegação principal">
    <button class="nav-button ${['castle','region','biome','starter'].includes(state.view)?'active':''}" data-action="navigate" data-target="castle" ${!state.started?'disabled':''}><span class="nav-icon">♜</span>Castelo</button>
    <button class="nav-button ${state.view==='character'?'active':''}" data-action="navigate" data-target="character" ${!state.started?'disabled':''}><span class="nav-icon">⚔</span>Personagem</button>
    <button class="nav-button ${state.view==='bestiary'?'active':''}" data-action="navigate" data-target="bestiary" ${!state.started?'disabled':''}><span class="nav-icon">⌕</span>Bestiário</button>
    <button class="nav-button ${state.view==='workshop'?'active':''}" data-action="navigate" data-target="workshop" ${!state.started?'disabled':''}><span class="nav-icon">⚒</span>Oficina</button>
  </nav><div class="footer-right"><span class="save-light"></span><span>PROGRESSO SALVO</span></div></footer>`;
  lastRenderedView=state.view;
  saveState();
  requestAnimationFrame(()=>{
    const restored=!viewChanged?findFocusSignature(savedFocus):null;
    focusControl(restored||defaultFocusTarget());
  });
}
function renderScene(){
  switch(state.view){
    case 'starter':return renderStarter();
    case 'castle':return renderCastle();
    case 'region':return renderRegion();
    case 'biome':return renderBiome();
    case 'battle':return renderBattle();
    case 'character':return renderTeam();
    case 'bestiary':return renderBestiary();
    case 'workshop':return renderWorkshop();
    default:state.view='castle';return renderCastle();
  }
}
function renderStarter(){
  const classes=Object.values(HERO_CLASSES).map((c,i)=>`<button class="class-choice ${state.creationClass===c.id?'selected':''} ${c.id}" data-action="select-class" data-id="${c.id}" aria-pressed="${state.creationClass===c.id}"><span class="class-portrait ${c.id}"><i></i><b>${c.icon}</b></span><span class="class-details"><strong>${c.name}</strong><small>${c.title.toUpperCase()}</small><span class="class-stats">${c.stats}</span><span class="class-passive">${c.passive}</span></span><span class="class-check">${state.creationClass===c.id?'◆':'◇'}</span></button>`).join('');
  const selected=HERO_CLASSES[state.creationClass]||HERO_CLASSES['magic-tanker'];
  return `<section class="scene creator-scene" data-scene="starter"><div class="creator-backdrop"><div class="creator-gear gear-one"></div><div class="creator-gear gear-two"></div><div class="creator-core"></div></div><div class="creator-panel"><div class="scene-kicker">LIMIAR · CRIAÇÃO DE PERSONAGEM</div><h1 class="scene-title">Escolha seu <em>herói.</em></h1><label class="creator-label" for="character-name">NOME</label><input id="character-name" class="character-name-input" maxlength="18" autocomplete="nickname" placeholder="Digite seu nome" value="${escapeAttr(state.creationName||'')}"><div class="creator-section-title">ESCOLHA SUA CLASSE</div><div class="class-choices" role="group" aria-label="Classes">${classes}</div><div class="class-preview-line"><span>${selected.name} · ${selected.passive}</span><span>${selected.passiveEffect}</span></div><button class="action-button creator-submit" data-action="create-character">Iniciar jornada <span>→</span></button></div></section>`;
}
function renderCastle(){
  const gates=REGIONS.map((r,i)=>`<button class="portal-gate" style="--portal:${r.color}" data-action="open-region" data-id="${r.id}"><span class="portal-number">PORTAL 0${i+1}</span><span class="portal-symbol">${r.icon}</span><span class="portal-name">${r.name}</span><span class="portal-desc">${r.biomes.length} BIOMAS</span><span class="portal-foot">${state.defeatedBosses.includes(r.id)?'REGENTE DERROTADO':'ENTRAR'} ↗</span></button>`).join('');
  const hero=state.hero;
  return `<section class="scene castle-scene" data-scene="castle"><div class="castle-panorama"><div class="castle-moon"></div><div class="castle-spires"></div></div><div class="castle-header"><div class="scene-kicker">CÂMARA CENTRAL</div><h1 class="scene-title">O Castelo <em>do Limiar.</em></h1></div><div class="portal-stage" role="group" aria-label="Portais">${gates}</div><div class="castle-lower"><div class="castle-lower-copy"><strong>${hero?`${escapeAttr(hero.name)} · ${HERO_CLASSES[hero.classId].name} · Nv. ${hero.level}`:'Personagem não criado'}</strong>${state.wins} vitórias · ${state.defeatedBosses.length}/4 regentes derrotados</div><div class="castle-actions"><button class="ghost-button" data-action="rest">✚ Descansar</button><button class="ghost-button" data-action="navigate" data-target="workshop">⚒ Arsenal</button><button class="ghost-button" data-action="export-save">⇩ Exportar</button><button class="ghost-button danger-button" data-action="reset">↺ Novo jogo</button></div></div></section>`;
}
function renderRegion(){
  const region=getRegion(state.chosenRegion),boss=REGION_BOSSES[region.id];
  const unlocked=(state.regionWins[region.id]||0)>=3,defeated=state.defeatedBosses.includes(region.id);
  const routes=region.biomes.map((b,i)=>{const known=b.species.filter(id=>state.discovered.includes(id)).length;return `<button class="biome-route" style="--route:${region.color};--sky:${b.backdrop}" data-action="open-biome" data-id="${b.id}"><div class="route-sky"><span class="route-glyph">${b.icon}</span></div><div class="route-index">TRILHA 0${i+1} · ${known}/2</div><h3>${b.name}</h3><div class="route-foot"><span>Entrar</span><span>↗</span></div></button>`}).join('');
  return `<section class="scene region-scene" data-scene="region" data-region="${region.id}"><div class="subnav-row"><button class="text-link" data-action="navigate" data-target="castle">← CASTELO</button><span class="scene-label">PORTAL ${REGIONS.findIndex(r=>r.id===region.id)+1} / 04</span></div><div class="region-mast"><div class="region-mast-copy"><div class="scene-kicker">REGIÃO · AMEAÇA ${'◆'.repeat(region.difficulty)}${'◇'.repeat(3-region.difficulty)}</div><h1 class="scene-title">${region.name}</h1></div><div class="region-mark">${region.icon}</div></div><div class="section-heading" style="margin-top:27px"><div class="scene-label">BIOMAS</div><div class="mini-copy">${state.regionWins[region.id]||0}/3 vitórias</div></div><div class="region-routes" role="group" aria-label="Biomas">${routes}</div><div class="rule-line"></div><div class="castle-lower"><div class="castle-lower-copy"><strong>${defeated?`${boss.name} · DERROTADO`:unlocked?`${boss.name} · DISPONÍVEL`:`${boss.name} · SELADO`}</strong>${Math.max(0,3-(state.regionWins[region.id]||0))} vitórias até o regente</div><button class="${unlocked&&!defeated?'action-button':'ghost-button'}" data-action="boss" data-id="${region.id}" ${!unlocked||defeated?'disabled':''}>${defeated?'✓ CONCLUÍDO':unlocked?'DESAFIAR REGENTE →':'SELADO'}</button></div></section>`;
}
function renderBiome(){
  const region=getRegion(state.chosenRegion),biome=getBiome(state.chosenRegion,state.chosenBiome);
  const species=biome.species.map(id=>getSpecies(id));
  return `<section class="scene biome-scene" data-scene="biome" data-region="${region.id}"><div class="biome-horizon" style="--biome-background:${biome.backdrop}"></div><div class="biome-scenery"><div class="scenery-ring"></div><div class="scenery-glyph">${biome.icon}</div></div><div class="biome-side"><div class="subnav-row"><button class="text-link" data-action="navigate" data-target="region">← ${region.name}</button><span class="scene-label">BIOMA</span></div><div class="scene-kicker">${region.name.toUpperCase()}</div><h1 class="scene-title">${biome.name}</h1><div class="scene-label" style="margin-top:22px">INIMIGOS</div><div class="biome-species">${species.map(s=>`<div class="species-chip"><span>${s.icon}</span><strong>${s.name}</strong><small>${s.type}</small></div>`).join('')}</div><button class="action-button encounter-button" data-action="encounter">⚔ Iniciar combate</button><div class="mini-copy" style="margin-top:13px">${state.explorations} encontros realizados</div></div></section>`;
}
function renderCombatant(mon,enemy=false){
  const s=getSpecies(mon.speciesId);
  const status=mon.status?`<div class="status-tag">${({poison:'☠ ENVENENADO',burn:'♨ EM CHAMAS',slow:'⌁ LENTO',shock:'ϟ ATORDOADO',fracture:'⚒ DEFESA QUEBRADA',weaken:'☾ ENFRAQUECIDO'})[mon.status.id]||'ALTERADO'} · ${mon.status.turns}</div>`:'';
  const portrait=mon.isHero?`<div class="hero-portrait ${mon.classId}"><span class="hero-aura"></span><span class="hero-body"></span><span class="hero-weapon"></span><b>${HERO_CLASSES[mon.classId].icon}</b></div>`:monsterToken(s,'huge');
  return `<div class="combatant ${enemy?'enemy':'ally'}" data-unit="${enemy?'enemy':'ally'}" style="--unit-color:${mon.isHero?HERO_CLASSES[mon.classId].accent:typeColor(s.type)}"><div class="combatant-meta">${enemy?(state.battle.boss?'REGENTE':state.battle.elite?'ELITE':'INIMIGO'):'PERSONAGEM'}</div>${portrait}<div class="combatant-name">${enemy&&state.battle.boss?REGION_BOSSES[state.chosenRegion].name:monsterName(mon)}</div><div class="combatant-level">NÍVEL ${mon.level} · ${mon.isHero?HERO_CLASSES[mon.classId].name.toUpperCase():s.type.toUpperCase()}</div>${status}${healthBar(mon,enemy)}</div>`;
}
function renderBattle(){
  const b=state.battle;if(!b)return '<section class="scene">Nenhum combate ativo.</section>';
  if(b.outcome)return renderBattleResult();
  const enemy=b.enemy,hero=activeMonster(),profile=getSpecies(hero.speciesId),enemySpecies=getSpecies(enemy.speciesId),busy=b.busy;
  const moves=profile.moves.map((id,i)=>{const m=MOVES[id],cost=m.cost||0,unaffordable=hero.energy<cost;return `<button class="move-button ${cost?'skill-cost':''}" data-action="move" data-id="${id}" aria-keyshortcuts="${['Q','W','E','R'][i]}" ${busy||unaffordable||(m.effect==='heal'&&hero.hp>=hero.maxHp)?'disabled':''}><strong>${['Q','W','E','R'][i]}. ${m.name}</strong><span>${m.effect==='guard'?'DEFESA':m.effect==='heal'?'CURA':`PODER ${m.power}`} · ${m.accuracy}% · ${cost?`${cost} FOCO`:'LIVRE'}</span></button>`}).join('');
  return `<section class="battle-scene" data-biome="${state.chosenBiome}" style="--hit-color:${typeColor(profile.type)}"><div class="battle-topline"><button class="battle-exit" data-action="try-run" ${busy||b.boss?'disabled':''} ${b.boss?'title="Regentes não permitem retirada"':''}>← Recuar</button><div class="battle-locus"><span>${getRegion(state.chosenRegion).name}</span> / ${getBiome(state.chosenRegion,state.chosenBiome).name}</div><div class="battle-locus">${b.boss?'REGENTE':b.elite?'ELITE':'COMBATE'} ${busy?'· AÇÃO EM CURSO':''}</div></div><div class="combat-field"><div class="combat-haze"></div><div class="combat-versus">VS</div>${renderCombatant(enemy,true)}${renderCombatant(hero,false)}</div><div class="combat-console"><div class="combat-console-inner"><div><div class="combat-heading"><strong>${escapeAttr(hero.name)}</strong><span>${busy?'RESOLVENDO AÇÃO':'ESCOLHA UMA HABILIDADE'}</span></div><div class="move-grid" role="group" aria-label="Habilidades">${moves}</div><div class="battle-logline" id="battle-logline">${escapeAttr(b.logs[b.logs.length-1]||'Seu turno.')}</div><div class="battle-keyboard-hint">Q W E R HABILIDADES · P POÇÃO · V ÉTER · ESC RECUAR</div></div><div><div class="combat-heading"><strong>Bolsa</strong><span>ITENS</span></div><div class="combat-utilities" role="group" aria-label="Itens"><button class="combat-utility" data-action="potion" aria-keyshortcuts="P" ${busy||state.items.potions<=0||hero.hp>=hero.maxHp?'disabled':''}>✚ Poção ×${state.items.potions}</button><button class="combat-utility" data-action="ether" aria-keyshortcuts="V" ${busy||state.items.ethers<=0||hero.energy>=hero.maxEnergy?'disabled':''}>✧ Éter ×${state.items.ethers}</button><button class="combat-utility run" data-action="try-run" aria-keyshortcuts="Escape" ${busy||b.boss?'disabled':''}>Recuar</button></div><div class="battle-resource-mini">FOCO ${hero.energy}/${hero.maxEnergy}</div></div></div></div><div class="fx-layer" id="fx-layer"></div></section>`;
}
function renderBattleResult(){
  const r=state.battle.outcome;
  const win=['win','boss'].includes(r.kind),title=r.kind==='boss'?'Regente derrotado':r.kind==='win'?'Vitória':r.kind==='escape'?'Retirada':'Derrota';
  const reward=win?`+${r.xp||90} XP　·　+${r.gold||120} fragmentos`:r.kind==='escape'?'Sem recompensa':'O personagem foi levado de volta ao castelo.';
  const buttons=r.kind==='defeat'?`<button class="action-button" data-action="result-castle">Retornar ao Castelo</button>`:`<button class="action-button" data-action="leave-battle">Continuar</button><button class="ghost-button" data-action="result-castle">Castelo</button>`;
  return `<div class="battle-result"><div class="result-content"><div class="result-symbol">${win?'✦':r.kind==='escape'?'↗':'◇'}</div><div class="result-eyebrow">RESULTADO</div><h2>${title}</h2><div class="result-reward">${reward}</div>${r.levels?`<div class="result-reward">Nível ${r.oldLevel} → ${r.newLevel}</div>`:''}<div class="result-actions">${buttons}</div></div></div>`;
}
function renderTeam(){
  const hero=state.hero;if(!hero)return '<section class="scene"><h1 class="scene-title">Personagem</h1></section>';
  const c=HERO_CLASSES[hero.classId],need=xpNeeded(hero.level),skills=heroSkills();
  return `<section class="scene character-scene" data-scene="character"><div class="content-heading"><div class="scene-kicker">FICHA DE PERSONAGEM</div><h1 class="scene-title">${escapeAttr(hero.name)}</h1></div><div class="character-sheet"><div class="character-hero-card"><div class="hero-portrait large ${hero.classId}"><span class="hero-aura"></span><span class="hero-body"></span><span class="hero-weapon"></span><b>${c.icon}</b></div><div class="character-class">${c.name.toUpperCase()}</div><div class="character-passive">${c.passive} · ${c.passiveEffect}</div><div class="character-level">NÍVEL ${hero.level}</div><div class="character-xp"><span style="width:${Math.min(100,hero.xp/need*100)}%"></span></div><small>${hero.xp} / ${need} XP</small><button class="ghost-button character-rest" data-action="rest">✚ Descansar</button></div><div class="character-details"><div class="character-stat-grid"><div><small>VIGOR</small><strong>${hero.hp}/${hero.maxHp}</strong></div><div><small>ATAQUE</small><strong>${hero.atk}</strong></div><div><small>DEFESA</small><strong>${hero.def}</strong></div><div><small>VELOCIDADE</small><strong>${hero.spd}</strong></div><div><small>FOCO</small><strong>${hero.energy}/${hero.maxEnergy}</strong></div><div><small>VITÓRIAS</small><strong>${state.wins}</strong></div></div><div class="section-subtitle">HABILIDADES</div><div class="character-skill-list">${skills.map((m,i)=>`<div class="character-skill"><span>${['Q','W','E','R'][i]}</span><div><strong>${m.name}</strong><small>${escapeAttr(m.hint)}</small></div><b>${m.cost?`${m.cost} FOCO`:'LIVRE'} · ${Number(m.cooldown).toFixed(1)}s</b></div>`).join('')}</div></div></div><div class="character-actions"><button class="ghost-button" data-action="navigate" data-target="bestiary">Bestiário</button><button class="ghost-button" data-action="navigate" data-target="workshop">Arsenal</button></div></section>`;
}
function renderBestiary(){
  const known=state.discovered.length;
  const cards=SPECIES.map(sp=>{const seen=state.discovered.includes(sp.id),searchable=seen?`${sp.name} ${sp.type}`.toLowerCase():'??? desconhecido';return `<article class="species-entry ${seen?'':'unknown'}" data-species-card data-search="${searchable}">${monsterToken(seen?sp:{...sp,icon:'?'},'')}<h3>${seen?sp.name:'Registro lacrado'}</h3><small>${seen?sp.type.toUpperCase():'???'}</small></article>`}).join('');
  return `<section class="scene" data-scene="bestiary"><div class="content-heading"><div class="scene-kicker">ARQUIVO DO LIMIAR</div><h1 class="scene-title">Bestiário</h1></div><div class="stats-ribbon"><div class="stat-block"><span>Inimigos encontrados</span><strong>${known}/${SPECIES.length}</strong></div><div class="stat-block"><span>Regentes derrotados</span><strong>${state.defeatedBosses.length}/4</strong></div></div><div class="toolbar"><input class="search-field" id="dex-search" type="search" aria-label="Pesquisar no bestiário" placeholder="Pesquisar inimigo..." autocomplete="off"><span class="mini-copy">${SPECIES.length} registros</span></div><div class="species-grid">${cards}</div></section>`;
}
function renderWorkshop(){
  const catalog=[{id:'potions',name:'Poção de Âmbar',icon:'✚',price:22,count:state.items.potions,kind:'potions',effect:'Recupera 45% do vigor.'},{id:'ethers',name:'Éter Condensado',icon:'✧',price:18,count:state.items.ethers,kind:'ethers',effect:'Recupera 45% do foco.'}];
  return `<section class="scene workshop-scene" data-scene="workshop"><div class="content-heading"><div class="scene-kicker">FORJA REAL</div><h1 class="scene-title">Arsenal</h1></div><div class="workshop-layout"><div class="workshop-engine"><div class="engine-wheel"><div class="engine-core">⚙</div></div></div><div><div class="section-subtitle">SUPRIMENTOS</div><div class="shop-items">${catalog.map(item=>`<article class="shop-item"><div class="shop-icon">${item.icon}</div><div><h3>${item.name}</h3><div class="shop-buy"><span class="mini-copy">Possui: ${item.count} · ◈ ${item.price}</span><button class="action-button" data-action="buy" data-kind="${item.kind}" data-id="${item.id}" ${state.gold<item.price?'disabled':''}>Comprar</button></div></div></article>`).join('')}</div></div></div></section>`;
}
function createCharacter(){
  const input=$('#character-name');
  const name=String(input?.value??state.creationName??'').trim().replace(/\s+/g,' ').slice(0,18);
  if(name.length<2){toast('Digite um nome com pelo menos 2 caracteres.','bad');focusControl(input);return;}
  const classId=HERO_CLASSES[state.creationClass]?state.creationClass:'magic-tanker';
  state.hero=createHero(classId,name,1);state.started=true;state.view='castle';state.gold=120;state.items={potions:4,ethers:3};
  journal(`${name} iniciou a jornada como ${HERO_CLASSES[classId].name}.`,'✦');playSound('evolve');renderApp();toast(`Personagem criado: ${name}.`,'good');
}
function selectClass(classId){if(!HERO_CLASSES[classId])return;state.creationClass=classId;renderApp();requestAnimationFrame(()=>focusControl(document.querySelector(`.class-choice[data-id="${classId}"]`)));}
function navigate(target){
  if(state.view==='battle'&&!state.battle?.outcome){toast('Finalize o combate antes de mudar de área.','bad');return;}
  if(state.view==='battle'&&state.battle?.outcome)state.battle=null;
  if(!state.started){toast('Crie seu personagem primeiro.','bad');return;}
  if(!['castle','character','bestiary','workshop','region'].includes(target))return;
  if(target==='region'&&!state.chosenRegion){toast('Escolha um portal primeiro.');return;}
  state.view=target;renderApp();
}
function openRegion(id){if(!REGIONS.some(r=>r.id===id))return;state.chosenRegion=id;state.chosenBiome=null;state.view='region';journal(`O portal para ${getRegion(id).name} foi aberto.`,'◇');renderApp();}
function openBiome(id){const region=getRegion(state.chosenRegion);if(!region.biomes.some(b=>b.id===id))return;state.chosenBiome=id;state.view='biome';renderApp();}
function findWildMonster(){
  const region=getRegion(state.chosenRegion),biome=getBiome(state.chosenRegion,state.chosenBiome);
  let speciesId=biome.species[rand(0,biome.species.length-1)];const hero=state.hero;
  const level=clamp((hero?.level||1)+region.difficulty-1+rand(0,1),1,32);
  if(level>=12&&EVOLUTION_DATA[speciesId]&&Math.random()<.14)speciesId=EVOLUTION_DATA[speciesId].id;
  return createMonster(speciesId,level);
}
function startEncounter(){
  if(!state.hero){toast('Crie seu personagem primeiro.','bad');return;}
  if(state.hero.hp<=0){toast('Descanse no castelo antes de explorar.','bad');return;}
  const enemy=findWildMonster(),elite=Math.random()<.09;
  if(elite){enemy.maxHp=Math.round(enemy.maxHp*1.35);enemy.hp=enemy.maxHp;enemy.atk=Math.round(enemy.atk*1.2);enemy.def=Math.round(enemy.def*1.12);enemy.spd=Math.round(enemy.spd*1.1);}
  addDiscovered(enemy.speciesId);
  state.battle={enemy,logs:[`${monsterName(enemy)} apareceu.`],outcome:null,busy:false,elite,boss:false,returnView:'biome'};
  state.view='battle';state.explorations+=1;journal(`${monsterName(enemy)} encontrado em ${getBiome(state.chosenRegion,state.chosenBiome).name}.`,elite?'✦':'!');renderApp();
}
function startBoss(regionId){
  if(!state.hero){toast('Crie seu personagem primeiro.','bad');return;}
  const boss=REGION_BOSSES[regionId];if(!boss||state.defeatedBosses.includes(regionId)||(state.regionWins[regionId]||0)<3)return;
  const enemy=createMonster(boss.species,boss.level);enemy.maxHp=Math.round(enemy.maxHp*2.25);enemy.hp=enemy.maxHp;enemy.atk=Math.round(enemy.atk*1.32);enemy.def=Math.round(enemy.def*1.3);enemy.spd=Math.round(enemy.spd*1.08);
  addDiscovered(enemy.speciesId);state.battle={enemy,logs:[`${boss.name} entrou em combate.`],outcome:null,busy:false,elite:true,boss:true,returnView:'region'};state.view='battle';journal(`Combate iniciado: ${boss.name}.`,'♜');renderApp();
}
function effectiveness(moveType,defType){if(TYPE_ADVANTAGE[moveType]?.includes(defType))return 1.45;if(TYPE_WEAKNESS[defType]?.includes(moveType))return .72;return 1;}
function dealDamage(attacker,defender,moveId){
  const move=MOVES[moveId];if(!move)return {damage:0,missed:true,critical:false,effective:1,ohko:false,move:{name:'Ação',type:'Neutro'},text:'A habilidade não foi encontrada.'};
  if(move.effect==='guard'){attacker.guardTurns=1;return {damage:0,heal:0,guard:true,missed:false,critical:false,effective:1,ohko:false,move,text:`${monsterName(attacker)} assumiu uma postura defensiva.`};}
  if(move.effect==='heal'){const heal=Math.min(attacker.maxHp-attacker.hp,Math.round(attacker.maxHp*.32));attacker.hp+=heal;return {damage:0,heal,missed:false,critical:false,effective:1,ohko:false,move,text:`${monsterName(attacker)} recuperou ${heal} de vigor.`};}
  const before=defender.hp;
  const precision=move.accuracy+(attacker.isHero&&attacker.classId==='archer-healer'?3:0)-(attacker.status?.id==='slow'?12:0)-(attacker.status?.id==='shock'?20:0);
  if(Math.random()*100>precision)return {damage:0,missed:true,critical:false,effective:1,ohko:false,move,text:`${monsterName(attacker)} tentou ${move.name}, mas errou!`};
  const aType=getSpecies(attacker.speciesId).type,dType=getSpecies(defender.speciesId).type,effective=effectiveness(move.type,dType),same=move.type===aType?1.16:1,variance=.92+Math.random()*.16,critChance=.075+(move.critBonus||0)+(attacker.isHero&&attacker.classId==='archer-healer' ? .085 : 0),critical=Math.random()<critChance,critMultiplier=critical?1.72:1;
  const defense=defender.def*(move.pierce?1-move.pierce:1);
  let raw=(move.power+attacker.atk*.68-defense*.32)*effective*same*variance*critMultiplier;
  if(attacker.status?.id==='weaken')raw*=.78;
  if(defender.status?.id==='fracture')raw*=1.2;
  if(defender.isHero&&defender.classId==='magic-tanker')raw*=.88;
  if(defender.guardTurns>0){raw*=.42;defender.guardTurns=0;}
  const hits=move.multi||1,damage=Math.max(2,Math.round(raw*(hits>1?.78:1)));defender.hp=Math.max(0,defender.hp-damage);
  let statusApplied=null;if(move.status&&defender.hp>0&&!defender.status&&Math.random()<move.status.chance){defender.status={id:move.status.id,turns:2};statusApplied=move.status.name;}
  const ohko=before>0&&defender.hp===0;let extra=effective>1?' Muito efetivo.':effective<1?' Pouco efetivo.':'';if(critical)extra+=' ACERTO CRÍTICO!';if(statusApplied)extra+=` ${statusApplied}!`;
  return {damage,missed:false,critical,effective,ohko,move,statusApplied,text:`${monsterName(attacker)} usou ${move.name}: ${damage} de dano.${extra}`};
}
function levelUp(hero,amount){
  const oldLevel=hero.level;hero.xp+=amount;let levels=0;
  while(hero.xp>=xpNeeded(hero.level)){hero.xp-=xpNeeded(hero.level);hero.level++;levels++;const c=HERO_CLASSES[hero.classId];const oldMax=hero.maxHp;hero.maxHp=Math.round(c.base.hp+hero.level*c.growth.hp);hero.hp=Math.min(hero.maxHp,hero.hp+Math.max(8,hero.maxHp-oldMax));hero.atk=Math.round(c.base.atk+hero.level*c.growth.atk);hero.def=Math.round(c.base.def+hero.level*c.growth.def);hero.spd=Math.round(c.base.spd+hero.level*c.growth.spd);hero.maxEnergy=c.maxEnergy;hero.energy=Math.min(hero.maxEnergy,hero.energy+14);}
  return {levels,oldLevel,newLevel:hero.level};
}
function finishBattle(kind,details={}){
  const b=state.battle;if(!b)return;const outcome={kind,...details};
  if(kind==='win'){
    state.wins++;state.regionWins[state.chosenRegion]=(state.regionWins[state.chosenRegion]||0)+1;
    const hero=state.hero,xp=22+b.enemy.level*6,gold=12+b.enemy.level*4,gain=hero?levelUp(hero,xp):{levels:0,oldLevel:1,newLevel:1};
    state.gold+=gold;hero.energy=Math.min(hero.maxEnergy,hero.energy+(hero.classId==='magic-tanker'?15:10));outcome.xp=xp;outcome.gold=gold;outcome.levels=gain.levels;outcome.oldLevel=gain.oldLevel;outcome.newLevel=gain.newLevel;
    journal(`${monsterName(b.enemy)} derrotado. +${xp} XP.`,'✦');
  }else if(kind==='boss'){
    state.defeatedBosses.push(state.chosenRegion);state.wins++;state.gold+=120;const gain=levelUp(state.hero,90);state.hero.hp=state.hero.maxHp;state.hero.energy=state.hero.maxEnergy;
    outcome.bossName=REGION_BOSSES[state.chosenRegion].name;outcome.xp=90;outcome.gold=120;outcome.levels=gain.levels;outcome.oldLevel=gain.oldLevel;outcome.newLevel=gain.newLevel;journal(`${outcome.bossName} derrotado. Selo recuperado.`,'♜');playSound('finisher');
  }else if(kind==='defeat'){
    if(state.hero){state.hero.hp=Math.max(1,Math.round(state.hero.maxHp*.45));state.hero.energy=Math.round(state.hero.maxEnergy*.35);state.hero.status=null;state.hero.guardTurns=0;}
    state.gold=Math.max(0,state.gold-12);journal('Derrota. Retorno ao castelo.','◇');
  }else if(kind==='escape'){outcome.message='Retirada concluída.';journal('Retirada do combate.','↗');}
  b.outcome=outcome;b.busy=false;renderApp();
}
function applyTurnStatus(mon){
  if(!mon.status)return null;const status=mon.status;let dmg=0;
  if(status.id==='poison'||status.id==='burn') {dmg=Math.max(2,Math.round(mon.maxHp*.07));mon.hp=Math.max(0,mon.hp-dmg);}
  status.turns--;if(status.turns<=0||mon.hp<=0)mon.status=null;
  return dmg?`${monsterName(mon)} sofreu ${dmg} de dano residual.`:null;
}
function spawnImpact(result,target){
  const scene=$('.battle-scene'),layer=$('#fx-layer');if(!scene||!layer)return;
  const targetNode=$(`.combatant.${target}`),token=$('.creature-token,.hero-portrait',targetNode);const rect=token?.getBoundingClientRect();const base=scene.getBoundingClientRect();
  const x=(rect?rect.left-base.left+rect.width*.52:base.width*.5),y=(rect?rect.top-base.top+rect.height*.44:base.height*.4);
  if(result.guard){
    const guard=document.createElement('div');guard.className='finisher-banner guard-banner';guard.textContent='GUARDA ATIVA';scene.appendChild(guard);targetNode?.classList.add('guard-pulse');
    for(let i=0;i<12;i++){const p=document.createElement('i');p.className='impact-spark';const a=Math.PI*2*i/12,d=rand(38,82);p.style.setProperty('--sx',`${x}px`);p.style.setProperty('--sy',`${y}px`);p.style.setProperty('--dx',`${Math.cos(a)*d}px`);p.style.setProperty('--dy',`${Math.sin(a)*d}px`);p.style.setProperty('--size',`${rand(4,8)}px`);p.style.setProperty('--spark','#d9c38f');layer.appendChild(p);}
    window.setTimeout(()=>{guard.remove();targetNode?.classList.remove('guard-pulse');},720);playSound('hit');return;
  }
  if(result.heal){const heal=document.createElement('div');heal.className='damage-number heal-number';heal.textContent=`+${result.heal}`;heal.style.left=`${x}px`;heal.style.top=`${y}px`;layer.appendChild(heal);for(let i=0;i<12;i++){const p=document.createElement('i');p.className='impact-spark';const a=Math.random()*Math.PI*2,d=rand(24,80);p.style.setProperty('--sx',`${x}px`);p.style.setProperty('--sy',`${y+16}px`);p.style.setProperty('--dx',`${Math.cos(a)*d}px`);p.style.setProperty('--dy',`${Math.sin(a)*d}px`);p.style.setProperty('--size',`${rand(3,7)}px`);p.style.setProperty('--spark','#8ed9b4');layer.appendChild(p);}return;}
  if(result.missed){const miss=document.createElement('div');miss.className='damage-number';miss.textContent='ERROU';miss.style.left=`${(rect?.left||base.left+base.width/2)-base.left+(rect?.width||80)/2}px`;miss.style.top=`${(rect?.top||base.top+base.height/2)-base.top}px`;layer.appendChild(miss);return;}
  scene.style.setProperty('--hit-color',result.move?typeColor(result.move.type):'#e4c17b');
  const hits=Math.max(1,result.move?.multi||1);
  if(hits>1){let remaining=result.damage;for(let hit=0;hit<hits;hit++){const amount=hit===hits-1?remaining:Math.floor(result.damage/hits);remaining-=amount;const num=document.createElement('div');num.className=`damage-number multi-hit ${result.critical?'critical':''}`;num.textContent=`-${amount}`;num.style.left=`${x+(hit-1)*18}px`;num.style.top=`${y-hit*12}px`;num.style.animationDelay=`${hit*.12}s`;layer.appendChild(num);}}
  else{const num=document.createElement('div');num.className=`damage-number ${result.critical?'critical':''} ${result.ohko?'finisher':''}`;num.textContent=`-${result.damage}`;num.style.left=`${x}px`;num.style.top=`${y}px`;layer.appendChild(num);}
  for(let i=0;i<(result.ohko?28:result.critical?22:12);i++){const p=document.createElement('i');p.className='impact-spark';const a=Math.random()*Math.PI*2,d=rand(35,result.ohko?165:100);p.style.setProperty('--sx',`${x}px`);p.style.setProperty('--sy',`${y+16}px`);p.style.setProperty('--dx',`${Math.cos(a)*d}px`);p.style.setProperty('--dy',`${Math.sin(a)*d}px`);p.style.setProperty('--size',`${rand(3,result.ohko?9:6)}px`);p.style.setProperty('--spark',result.critical?'#ffd27a':typeColor(result.move?.type||'Metal'));layer.appendChild(p);}
  for(let i=0;i<(result.critical?8:4);i++){const line=document.createElement('i');line.className='impact-line';line.style.setProperty('--sx',`${x}px`);line.style.setProperty('--sy',`${y+14}px`);line.style.setProperty('--length',`${rand(45,125)}px`);line.style.setProperty('--angle',`${rand(0,359)}deg`);line.style.setProperty('--spark',result.critical?'#fff0be':typeColor(result.move?.type||'Metal'));layer.appendChild(line);}
  const flash=document.createElement('div');flash.className='screen-flash';flash.style.setProperty('--fx',`${x/base.width*100}%`);flash.style.setProperty('--fy',`${y/base.height*100}%`);layer.appendChild(flash);
  const attacker=target==='enemy'?'.combatant.ally':'.combatant.enemy';const attackerNode=$(attacker);attackerNode?.classList.add('attacking');targetNode?.classList.add('hit-recoil');
  if(result.ohko)scene.classList.add('one-hit-impact');else if(result.critical)scene.classList.add('critical-shake');else if(result.damage>=Math.max(1,Math.round((result.targetMax||1)*.36)))scene.classList.add('heavy-shake');
  playSound(result.ohko?'finisher':result.critical?'critical':'hit');
  window.setTimeout(()=>{scene.classList.remove('critical-shake','heavy-shake','one-hit-impact');attackerNode?.classList.remove('attacking');targetNode?.classList.remove('hit-recoil');},900);
}
async function playCombatFx(result,target){
  if(result.guard){spawnImpact(result,target);await wait(700);}
  else if(result.damage>0||result.heal){result.targetMax=target==='enemy'?state.battle.enemy.maxHp:activeMonster()?.maxHp;spawnImpact(result,target);await wait(result.ohko?900:result.critical?650:result.heal?620:result.move?.multi?720:480);}
  else if(result.missed){spawnImpact(result,target);await wait(520);}
  if(result.ohko){const scene=$('.battle-scene');if(scene){const title=document.createElement('div');title.className='finisher-banner';title.textContent='GOLPE DEVASTADOR';scene.appendChild(title);await wait(1000);title.remove();}}
}
async function enemyTurn(){
  const b=state.battle;if(!b||b.outcome)return;
  const enemy=b.enemy,hero=state.hero;if(!hero||hero.hp<=0){finishBattle('defeat');return;}
  b.busy=true;renderApp();await wait(280);
  const profile=getSpecies(enemy.speciesId),moveId=profile.moves[rand(0,profile.moves.length-1)];
  const result=dealDamage(enemy,hero,moveId);addLog(result.text);renderApp();await playCombatFx(result,'ally');
  const residual=applyTurnStatus(hero);if(residual){addLog(residual);renderApp();await wait(240);}
  if(hero.hp<=0){finishBattle('defeat');return;}
  const focusGain=hero.classId==='magic-tanker'?15:10;hero.energy=Math.min(hero.maxEnergy,hero.energy+focusGain);
  b.busy=false;renderApp();
}
async function useMove(moveId){
  const b=state.battle,hero=state.hero;if(!b||b.outcome||b.busy||!hero||hero.hp<=0)return;
  const move=MOVES[moveId];if(!heroSkills().some(skill=>skill.id===moveId)||!move)return;
  const cost=move.cost||0;if(hero.energy<cost){toast('Foco insuficiente.','bad');return;}
  if(move.effect==='heal'&&hero.hp>=hero.maxHp){toast('Seu vigor já está completo.','bad');return;}
  b.busy=true;hero.energy-=cost;const result=dealDamage(hero,b.enemy,moveId);addLog(result.text);renderApp();await wait(150);await playCombatFx(result,(result.heal||result.guard)?'ally':'enemy');
  if(b.enemy.hp<=0){if(b.boss)finishBattle('boss');else finishBattle('win');return;}
  const residual=applyTurnStatus(b.enemy);if(residual){addLog(residual);renderApp();await wait(230);if(b.enemy.hp<=0){if(b.boss)finishBattle('boss');else finishBattle('win');return;}}
  await enemyTurn();
}
async function usePotion(){
  const b=state.battle,hero=state.hero;if(!b||b.busy||b.outcome||state.items.potions<=0||hero.hp>=hero.maxHp)return;
  b.busy=true;state.items.potions--;const recovered=Math.min(hero.maxHp-hero.hp,Math.round(hero.maxHp*.45));hero.hp+=recovered;addLog(`${hero.name} usou uma Poção de Âmbar: +${recovered} VIGOR.`);renderApp();playSound('potion');await wait(320);await enemyTurn();
}
async function useEther(){
  const b=state.battle,hero=state.hero;if(!b||b.busy||b.outcome||state.items.ethers<=0||hero.energy>=hero.maxEnergy)return;
  b.busy=true;state.items.ethers--;const recovered=Math.min(hero.maxEnergy-hero.energy,Math.round(hero.maxEnergy*.45));hero.energy+=recovered;addLog(`${hero.name} usou Éter Condensado: +${recovered} FOCO.`);renderApp();playSound('evolve');await wait(320);await enemyTurn();
}
async function tryRun(){
  const b=state.battle,hero=state.hero;if(!b||b.busy||b.outcome)return;if(b.boss){toast('Não é possível recuar de um regente.','bad');return;}
  const chance=clamp(.48+((hero?.spd||10)-b.enemy.spd)*.018,.2,.88);b.busy=true;renderApp();await wait(180);
  if(Math.random()<chance)finishBattle('escape');else{addLog('A passagem foi bloqueada!');renderApp();toast('A retirada falhou.','bad');await enemyTurn();}
}
function leaveBattle(){if(!state.battle?.outcome)return;const destination=state.battle.returnView||'biome';state.battle=null;state.view=destination;renderApp();}
function resultCastle(){state.battle=null;state.view='castle';state.chosenBiome=null;renderApp();}
function restTeam(){
  if(!state.hero){toast('Crie seu personagem primeiro.','bad');return;}
  state.hero.hp=state.hero.maxHp;state.hero.energy=state.hero.maxEnergy;state.hero.status=null;state.hero.guardTurns=0;
  journal('Personagem descansou.','✚');renderApp();toast('Vigor e foco restaurados.','good');
}
function buyItem(kind,id){
  const catalog={potions:{price:22,name:'Poção de Âmbar'},ethers:{price:18,name:'Éter Condensado'}};
  const item=catalog[kind];if(!item)return;if(state.gold<item.price){toast('Fragmentos insuficientes.','bad');return;}
  state.gold-=item.price;state.items[kind]=(state.items[kind]||0)+1;playSound('tap');renderApp();toast(`${item.name} adquirido.`,'good');
}
function toggleSound(){state.sound=!state.sound;renderApp();toast(state.sound?'Áudio procedural ativado.':'Áudio procedural desativado.');if(state.sound)playSound('tap');}
async function toggleFullscreen(){try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen();}catch(_){toast('Tela cheia não está disponível neste navegador.','bad');}}
function overlayRoot(){return $('#overlay-root');}
function clearOverlay(){
  const root=overlayRoot();if(!root)return;
  root.innerHTML='';delete root.dataset.overlayType;
}
function renderPauseMenu(page='main',focusAction=''){
  const root=overlayRoot();if(!root)return;
  pauseMenuOpen=true;pauseMenuPage=page;root.dataset.overlayType='pause';
  const settings=state.settings||(state.settings={screenShake:true});
  let content='';
  if(page==='settings'){
    content=`<div class="pause-section-label">PREFERÊNCIAS</div>
      <div class="pause-option-list">
        <button class="pause-option" data-action="pause-sound"><span class="pause-option-icon">${state.sound?'♫':'♪'}</span><span><strong>Áudio</strong><small>${state.sound?'Ativado':'Desativado'}</small></span><kbd>M</kbd><b>${state.sound?'LIGADO':'DESLIGADO'}</b></button>
        <button class="pause-option" data-action="pause-screen-shake"><span class="pause-option-icon">✺</span><span><strong>Tremor de impacto</strong><small>Feedback visual de ataques e críticos</small></span><b>${settings.screenShake?'LIGADO':'DESLIGADO'}</b></button>
        <button class="pause-option" data-action="pause-fullscreen"><span class="pause-option-icon">⛶</span><span><strong>Tela cheia</strong><small>Alternar modo de exibição</small></span><kbd>F</kbd><b>ALTERAR</b></button>
      </div><div class="pause-actions"><button class="ghost-button" data-action="pause-back">← VOLTAR</button></div>`;
  }else if(page==='controls'){
    content=`<div class="pause-section-label">CONTROLES DO JOGO</div>
      <div class="pause-control-grid">
        <div><strong>MOVIMENTO</strong><span>SEGURE BOTÃO DIREITO E MOVA O CURSOR PARA GUIAR O HERÓI</span></div><div><strong>SELEÇÃO / INTERAÇÃO</strong><span>BOTÃO ESQUERDO · TAB PARA ALTERNAR ALVO</span></div>
        <div><strong>ATAQUE BÁSICO</strong><span>A · NA DIREÇÃO DO CURSOR</span></div><div><strong>MAGIAS</strong><span>Q · W · E · R · PREPARE E CONFIRME COM BOTÃO ESQUERDO</span></div><div><strong>MIRA DAS MAGIAS</strong><span>PRÉVIA DA ÁREA OU DIREÇÃO ANTES DE LANÇAR</span></div>
        <div><strong>INTERAGIR</strong><span>ESPAÇO · OBJETO OU PERSONAGEM PRÓXIMO</span></div><div><strong>POÇÃO / ÉTER</strong><span>1 / 2</span></div>
        <div><strong>INTERAGIR</strong><span>ENTER</span></div><div><strong>CÂMERA</strong><span>LIVRE POR PADRÃO · MEIO / ARRASTE NO TERRENO · Y PRENDE AO HERÓI · ZOOM LIMITADO</span></div>
        <div><strong>SHIFT / WASD</strong><span>DESATIVADOS NA EXPLORAÇÃO</span></div><div><strong>PAUSAR</strong><span>ESC</span></div><div><strong>SOM</strong><span>M</span></div><div><strong>TELA CHEIA</strong><span>F</span></div>
      </div><div class="pause-actions"><button class="ghost-button" data-action="pause-back">← VOLTAR</button></div>`;
  }else{
    const location=state.view==='castle'?'Castelo':state.view==='region'?'Região':'Exploração';
    content=`<div class="pause-status"><span>LOCAL ATUAL</span><strong>${location}</strong><i></i><span>JORNADA SALVA</span></div>
      <div class="pause-main-actions">
        <button class="pause-primary" data-action="pause-resume"><span>▶</span><strong>Continuar jornada</strong><kbd>ESC</kbd></button>
        <button class="pause-menu-action" data-action="pause-character"><span>⚔</span><strong>Personagem</strong></button>
        <button class="pause-menu-action" data-action="pause-bestiary"><span>⌕</span><strong>Bestiário</strong></button>
        <button class="pause-menu-action" data-action="pause-workshop"><span>⚒</span><strong>Oficina</strong></button>
        <button class="pause-menu-action" data-action="pause-settings"><span>⚙</span><strong>Configurações</strong></button>
        <button class="pause-menu-action" data-action="pause-controls"><span>⌨</span><strong>Controles</strong></button>
      </div><div class="pause-actions pause-bottom-actions">
        <button class="ghost-button" data-action="pause-save">SALVAR JORNADA</button>
        ${state.view!=='castle'?'<button class="ghost-button" data-action="pause-return-castle">VOLTAR AO CASTELO</button>':''}
      </div>`;
  }
  root.innerHTML=`<div class="pause-scrim"><section class="pause-panel ${page==='main'?'main-page':''}" role="dialog" aria-modal="true" aria-labelledby="pause-title" aria-describedby="pause-subtitle" tabindex="-1"><div class="pause-ornament pause-ornament-a"></div><div class="pause-ornament pause-ornament-b"></div><header class="pause-header"><div class="pause-kicker">LIMIAR · JORNADA SUSPENSA</div><h2 id="pause-title">${page==='settings'?'Configurações':page==='controls'?'Controles':'Pausado'}</h2><p id="pause-subtitle">${page==='settings'?'Ajuste a apresentação da jornada.':page==='controls'?'Comandos disponíveis durante a exploração.':'O mundo está em pausa.'}</p></header>${content}<footer class="pause-footer"><span>ESC <i>·</i> ${page==='main'?'RETOMAR':'VOLTAR'}</span><span>WASD / SETAS <i>·</i> NAVEGAR</span><span>ENTER <i>·</i> CONFIRMAR</span></footer></section></div>`;
  const preferred=focusAction?root.querySelector(`[data-action="${focusAction}"]`):null;
  requestAnimationFrame(()=>focusControl(preferred||root.querySelector('[data-action="pause-resume"]')||root.querySelector('.pause-panel')));
}
function openPauseMenu(){
  if(!state.started||!['castle','region','biome'].includes(state.view)||pauseMenuOpen||overlayRoot()?.innerHTML.trim())return false;
  pauseReturnFocus=document.activeElement;
  window.LimiarWorldAPI?.save?.();
  renderPauseMenu('main','pause-resume');
  return true;
}
function closePauseMenu(){
  if(!pauseMenuOpen)return false;
  pauseMenuOpen=false;pauseMenuPage='main';clearOverlay();
  const returnTo=pauseReturnFocus;pauseReturnFocus=null;
  requestAnimationFrame(()=>focusControl(returnTo&&returnTo.isConnected&&returnTo!==document.body&&returnTo!==document.documentElement?returnTo:$('#stage')));
  return true;
}
function showModal(title,body,confirmLabel,onConfirm){
  const root=overlayRoot();if(!root)return;
  if(pauseMenuOpen){pauseMenuOpen=false;pauseMenuPage='main';}
  modalReturnFocus=document.activeElement;root.dataset.overlayType='dialog';
  root.innerHTML=`<div class="modal-scrim"><div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="limiar-modal-title" tabindex="-1"><h2 id="limiar-modal-title">${title}</h2>${body}<div class="modal-actions"><button class="ghost-button" data-action="modal-close">Cancelar</button><button class="action-button" data-action="modal-confirm">${confirmLabel}</button></div></div></div>`;
  const btn=$('[data-action="modal-confirm"]',root);
  btn.addEventListener('click',()=>{
    const returnTo=modalReturnFocus;clearOverlay();modalReturnFocus=null;
    try{onConfirm();}finally{requestAnimationFrame(()=>{if(returnTo&&returnTo.isConnected)focusControl(returnTo);else if(!overlayRoot()?.innerHTML.trim())focusControl(defaultFocusTarget());});}
  },{once:true});
  requestAnimationFrame(()=>focusControl($('[data-action="modal-close"]',root)));
}
function closeModal(){
  const root=overlayRoot();if(!root||!root.innerHTML)return false;
  clearOverlay();const returnTo=modalReturnFocus;modalReturnFocus=null;
  if(returnTo&&returnTo.isConnected&&returnTo!==document.body&&returnTo!==document.documentElement)requestAnimationFrame(()=>focusControl(returnTo));
  else requestAnimationFrame(()=>focusControl(defaultFocusTarget()));
  return true;
}
function resetGame(){showModal('Novo jogo?','','Apagar progresso',()=>{[SAVE_KEY,...LEGACY_SAVE_KEYS].forEach(key=>localStorage.removeItem(key));state=initialState();renderApp();toast('Novo jogo.');});}
function exportSave(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='limiar-jornada.json';a.click();URL.revokeObjectURL(url);toast('Arquivo de jornada exportado.','good');}

// Centralized event delegation: controls remain functional after every scene transition.
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-action]');if(!button||button.disabled)return;const action=button.dataset.action,id=button.dataset.id;
  try{
    switch(action){
      case 'create-character':createCharacter();break;
      case 'select-class':selectClass(id);break;
      case 'navigate':navigate(button.dataset.target);break;
      case 'open-region':openRegion(id);break;
      case 'open-biome':openBiome(id);break;
      case 'encounter':startEncounter();break;
      case 'boss':startBoss(id);break;
      case 'move':await useMove(id);break;
      case 'potion':await usePotion();break;
      case 'ether':await useEther();break;
      case 'try-run':await tryRun();break;
      case 'leave-battle':leaveBattle();break;
      case 'result-castle':resultCastle();break;
      case 'rest':restTeam();break;
      case 'buy':buyItem(button.dataset.kind,id);break;
      case 'sound':toggleSound();break;
      case 'fullscreen':await toggleFullscreen();break;
      case 'reset':resetGame();break;
      case 'modal-close':closeModal();break;
      case 'export-save':exportSave();break;
      case 'open-pause':openPauseMenu();break;
      case 'pause-resume':closePauseMenu();break;
      case 'pause-settings':renderPauseMenu('settings');break;
      case 'pause-controls':renderPauseMenu('controls');break;
      case 'pause-back':renderPauseMenu('main');break;
      case 'pause-sound':toggleSound();renderPauseMenu('settings','pause-sound');break;
      case 'pause-screen-shake':state.settings=state.settings||{};state.settings.screenShake=state.settings.screenShake===false;saveState();renderPauseMenu('settings','pause-screen-shake');break;
      case 'pause-fullscreen':await toggleFullscreen();break;
      case 'pause-save':window.LimiarWorldAPI?.save?.();saveState();toast('Jornada salva com segurança.','good');break;
      case 'pause-return-castle':closePauseMenu();state.exploreReturnView=null;state.view='castle';renderApp();saveState();toast('Você retornou ao castelo.');break;
      case 'pause-character':case 'pause-bestiary':case 'pause-workshop':{
        const target=action==='pause-character'?'character':action==='pause-bestiary'?'bestiary':'workshop';
        closePauseMenu();state.exploreReturnView=state.view;state.view=target;renderApp();break;
      }
      default:break;
    }
  }catch(err){console.error('Ação do jogo falhou:',action,err);toast('Algo saiu do ritmo. A ação foi interrompida com segurança.','bad');if(state.battle){state.battle.busy=false;renderApp();}}
});
document.addEventListener('input',event=>{if(event.target.id==='character-name'){state.creationName=event.target.value.slice(0,18);return;}if(event.target.id==='dex-search'){const q=event.target.value.trim().toLowerCase();document.querySelectorAll('[data-species-card]').forEach(card=>card.hidden=Boolean(q)&&!card.dataset.search.includes(q));}});
function nearestDirectional(from,candidates,direction){
  if(!from)return null;
  const a=from.getBoundingClientRect(),ax=a.left+a.width/2,ay=a.top+a.height/2;
  const scored=[];
  for(const el of candidates){
    if(el===from)continue;
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,dx=x-ax,dy=y-ay;
    let primary,perpendicular;
    if(direction==='left'){if(dx>=-3)continue;primary=-dx;perpendicular=Math.abs(dy);}
    else if(direction==='right'){if(dx<=3)continue;primary=dx;perpendicular=Math.abs(dy);}
    else if(direction==='up'){if(dy>=-3)continue;primary=-dy;perpendicular=Math.abs(dx);}
    else{if(dy<=3)continue;primary=dy;perpendicular=Math.abs(dx);}
    scored.push({el,score:primary+perpendicular*1.65+Math.abs(primary)*.04});
  }
  scored.sort((x,y)=>x.score-y.score);
  return scored[0]?.el||null;
}
function nearestOverlayDirectional(from,candidates,direction){
  if(!from)return null;
  const a=from.getBoundingClientRect(),ax=a.left+a.width/2,ay=a.top+a.height/2;
  let best=null,bestScore=Infinity;
  for(const el of candidates){
    if(el===from)continue;
    const r=el.getBoundingClientRect(),dx=r.left+r.width/2-ax,dy=r.top+r.height/2-ay;
    const primary=(direction==='left'?-dx:direction==='right'?dx:direction==='up'?-dy:dy);
    if(primary<=3)continue;
    const perpendicular=(direction==='left'||direction==='right'?Math.abs(dy):Math.abs(dx));
    // Penaliza diagonais para que uma opção alinhada vença botões largos de outra linha.
    const score=primary+perpendicular*3.0+primary*.02;
    if(score<bestScore){best=el;bestScore=score;}
  }
  return best;
}
function moveKeyboardFocus(direction){
  const current=document.activeElement;
  if(isEditableTarget(current))return false;
  let group=current?.closest?.(KEY_GROUP_SELECTOR)||null;
  let scoped=group?visibleFocusable(group):visibleFocusable($('#app'));
  if(!scoped.length)scoped=visibleFocusable($('#app'));
  if(!scoped.includes(current)){
    const first=defaultFocusTarget();if(first){focusControl(first);return true;}return false;
  }
  let next=nearestDirectional(current,scoped,direction);
  // When a compact menu reaches its edge, continue spatially through the rest of the game.
  if(!next&&group){
    const all=visibleFocusable($('#app'));
    next=nearestDirectional(current,all,direction);
  }
  // Horizontal menus (the bottom navigation and HUD) wrap at their ends.
  if(!next&&group&&['main-nav','hud-actions'].some(name=>group.classList.contains(name))&&(direction==='left'||direction==='right')){
    const r=current.getBoundingClientRect();
    const ordered=[...scoped].sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left);
    next=direction==='right'?ordered[0]:ordered[ordered.length-1];
    if(next===current)next=null;
  }
  if(next){focusControl(next);return true;}
  return false;
}
function handleBackKey(){
  if(overlayRoot()?.innerHTML.trim()){
    if(pauseMenuOpen){if(pauseMenuPage!=='main'){renderPauseMenu('main','pause-resume');return true;}closePauseMenu();return true;}
    closeModal();return true;
  }
  if(state.started&&['castle','region','biome'].includes(state.view)){openPauseMenu();return true;}
  const search=$('#dex-search');
  if(search&&search.value){search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));focusControl(search);return true;}
  if(state.view==='battle'&&state.battle){
    if(state.battle.busy)return true;
    if(state.battle.outcome){if(state.battle.outcome.kind==='defeat')resultCastle();else leaveBattle();return true;}
    tryRun();return true;
  }
  const parent={region:'castle',biome:'region',character:'castle',bestiary:'castle',workshop:'castle'}[state.view];
  if(parent){navigate(parent);return true;}
  return false;
}
document.addEventListener('keydown',event=>{
  document.documentElement.classList.add('keyboard-mode');
  const overlay=overlayRoot();
  if(overlay?.innerHTML.trim()){
    const panel=overlay.querySelector('[role="dialog"]');
    const items=panel?visibleFocusable(panel):[];
    if(event.key==='Tab'){
      if(items.length){const first=items[0],last=items[items.length-1];if(!items.includes(document.activeElement)){event.preventDefault();focusControl(event.shiftKey?last:first);}else if(event.shiftKey&&document.activeElement===first){event.preventDefault();focusControl(last);}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();focusControl(first);}}
      return;
    }
    if(event.key==='Escape'||event.key==='Backspace'){
      event.preventDefault();event.stopImmediatePropagation();
      if(pauseMenuOpen){if(pauseMenuPage!=='main')renderPauseMenu('main','pause-resume');else closePauseMenu();}
      else closeModal();
      return;
    }
    if(pauseMenuOpen&&!isEditableTarget(event.target)&&(event.key.toLowerCase()==='m'||event.key.toLowerCase()==='f')){
      event.preventDefault();event.stopImmediatePropagation();
      if(event.key.toLowerCase()==='m'){toggleSound();renderPauseMenu(pauseMenuPage,'pause-sound');}
      else toggleFullscreen();
      return;
    }
    const overlayDirections={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',W:'up',s:'down',S:'down',a:'left',A:'left',d:'right',D:'right'};
    if(overlayDirections[event.key]&&!isEditableTarget(event.target)&&items.length){
      event.preventDefault();event.stopImmediatePropagation();
      const direction=overlayDirections[event.key],current=document.activeElement;
      let next=items.includes(current)?nearestOverlayDirectional(current,items,direction):items[0];
      if(!next){const ordered=(direction==='up'||direction==='down')?[...items].sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top):[...items].sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left);next=direction==='up'||direction==='left'?ordered[ordered.length-1]:ordered[0];}
      if(next)focusControl(next);
      return;
    }
    return; // Nenhuma entrada do jogo atravessa uma pausa ou diálogo.
  }
  if(event.key==='Tab')return; // Preserva a ordem nativa fora de overlays.
  if(event.key==='Escape'){
    // Primeiro ESC devolve o cursor ao sistema operacional; um segundo ESC abre a pausa.
    if(document.pointerLockElement){try{document.exitPointerLock?.();}catch(_){}event.preventDefault();return;}
    if(handleBackKey())event.preventDefault();return;
  }
  if(event.key==='Backspace'&&!isEditableTarget(event.target)){if(handleBackKey())event.preventDefault();return;}
  if($('#overlay-root')?.innerHTML)return; // Dialogs trap interaction until confirmed or dismissed.
  if(state.view==='battle'&&state.battle&&!state.battle.busy&&!state.battle.outcome&&!isEditableTarget(event.target)){
    const battleKey=event.key.toLowerCase();
    if(['q','w','e','r'].includes(battleKey)){
      const moveId=heroSkills()[['q','w','e','r'].indexOf(battleKey)]?.id;
      if(moveId){event.preventDefault();useMove(moveId);}return;
    }
    const itemActions={p:()=>usePotion(),v:()=>useEther()};
    if(itemActions[battleKey]){event.preventDefault();itemActions[battleKey]();return;}
  }
  const directionKeys={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',W:'up',s:'down',S:'down',a:'left',A:'left',d:'right',D:'right'};
  if(directionKeys[event.key]&&!isEditableTarget(event.target)){
    if(moveKeyboardFocus(directionKeys[event.key]))event.preventDefault();
    return;
  }
  if(event.target?.id==='character-name'&&event.key==='Enter'){event.preventDefault();createCharacter();return;}
  if(state.view==='starter'&&!isEditableTarget(event.target)&&['1','2'].includes(event.key)){event.preventDefault();selectClass(['magic-tanker','archer-healer'][Number(event.key)-1]);return;}
  if(isEditableTarget(event.target))return;
  if((event.key==='m'||event.key==='M')&&!event.ctrlKey&&!event.metaKey){event.preventDefault();toggleSound();return;}
  if((event.key==='f'||event.key==='F')&&!event.ctrlKey&&!event.metaKey){event.preventDefault();toggleFullscreen();return;}
  if(event.key==='/'&&state.view==='bestiary'){
    const search=$('#dex-search');if(search){event.preventDefault();focusControl(search);}
  }
});
document.addEventListener('pointerdown',()=>document.documentElement.classList.remove('keyboard-mode'));

// Repair and initialize state; the game never restores a half-finished animation.
if(state.hero)state.hero=normalizeHero(state.hero);
state.started=!!state.hero;
if(state.started&&state.view==='starter')state.view='castle';
if(!state.started)state.view='starter';
renderApp();
