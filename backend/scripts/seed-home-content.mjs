// Original placeholder editorial content. Photos are intentionally blank for admin upload.
import mysql from 'mysql2/promise';
process.loadEnvFile(new URL('../.env',import.meta.url));
const url=new URL(process.env.EDEN_MYSQL_URL);
if(!['127.0.0.1','localhost'].includes(url.hostname))throw new Error('This sample seed is local-only.');
const db=mysql.createPool(url.href);
const ideas=[
  ['Trending Bathroom Ideas and Designs','A calmer bathroom, one thoughtful detail at a time.',['Layered lighting','Warm wood and white','Walk-in shower','Compact vanity','Everyday storage']],
  ['Cabinet Ideas for Every Room','Storage that earns its place in your home.',['Tall pantry','Built-in shelves','Under-stair storage','Utility cabinet','Bedroom wardrobe']],
  ['House Exterior Inspiration','Welcoming entrances and practical outdoor spaces.',['Front entrance','Covered porch','Garden path','Courtyard','Evening lighting']],
  ['Kitchen Ideas and Details','Make the heart of your home work for your everyday life.',['Kitchen island','Breakfast corner','Open shelving','Task lighting','Small kitchen']],
  ['Neutral Palettes','Texture, natural light and considered color.',['Warm white','Natural oak','Soft stone','Linen textures','Earthy accents']],
];
const blogs=[
  ['What to Do When You Don’t Have Space for a Utility Room','Make a compact corner work harder without taking over the room.',[
    'Start with the tasks you actually need a utility area to handle. Laundry, cleaning supplies and drying space do not always need to live in one dedicated room. List the essentials before choosing any cabinetry.',
    'Look for a tall cupboard, an under-stair space or the quiet end of a kitchen run. Measure appliances and leave the clearances specified by the manufacturer. Access to water, drainage and ventilation should be checked by a qualified professional before any work begins.',
    'Use adjustable shelves for everyday supplies and keep frequently used items at a comfortable height. A pull-out basket can collect laundry, while a fold-away surface can provide a place to sort it.',
    'Let the finishes belong to the surrounding room. Matching doors and a simple palette help the utility corner feel planned. Keep cleaning products secure and away from children, and avoid overcrowding the space.',
    'Before committing, live with a simple temporary arrangement for a week. Notice which items you reach for and what gets in your way. Those observations will make your final brief more useful to your contractor.'
  ]],
  ['Edwardian-Inspired Bedroom Ideas for a Modern Home','Balance period character with a comfortable, uncluttered bedroom.',[
    'Begin with the proportions of the room rather than a collection of period accessories. A clear route around the bed and a place for everyday belongings matter as much as decorative detail.',
    'Simple wall molding, a quiet paint color and natural fabrics can suggest traditional character without overwhelming the space. In an older property, ask a suitable professional before altering original features.',
    'Choose a few pieces with warmth and texture. A timber bedside table, a softly patterned curtain or a reading lamp can add character. Leave space between pieces so each one has room to breathe.',
    'Use more than one source of light. Bedside reading lights and softer ambient lighting make the room useful at different times of day. Ask an electrician to assess any changes to wiring.',
    'Finish by editing what is visible. Keep a few meaningful objects and give the rest a home in closed storage. A restful bedroom is often the result of good practical decisions.'
  ]],
  ['Bunk Bed Ideas That Make a Shared Room Feel Bigger','Plan circulation, storage and flexibility before selecting furniture.',[
    'Measure the room and the ceiling height carefully. Check the bed manufacturer’s safety guidance, age recommendations and required clearances before choosing a layout.',
    'Leave a clear route to the door and avoid placing a bed where a window, heater or ceiling fixture could create a hazard. Access to the upper bunk should be comfortable and suitable for the people using it.',
    'Give each person a small personal zone. A shelf, a reading light and a drawer can help a shared room feel considered. Secure tall furniture and follow installation instructions.',
    'Look for storage that uses the full height of the room without narrowing the walking space. Under-bed drawers can hold bedding; labeled baskets can keep daily items easy to find.',
    'Choose a layout that can adapt as needs change. Keep the palette simple and let textiles and a few personal details bring variety. Discuss built-in furniture with a qualified maker before ordering.'
  ]],
];
const created=[];
try{
  for(const [index,[title,caption,labels]] of ideas.entries()){
    const [[existing]]=await db.execute('SELECT id FROM home_content WHERE kind=? AND title=?',['idea',title]);
    if(existing)continue;
    const media=labels.map((caption,i)=>({id:'photo'+(i+1),url:'',caption}));
    const [result]=await db.execute('INSERT INTO home_content (kind,title,caption,cover_url,media,body,active,sort_order) VALUES (?,?,?,?,?,?,1,?)',['idea',title,caption,'',JSON.stringify(media),'[]',index*20]);
    created.push({id:result.insertId,kind:'idea',title,placeholderPhotos:5});
  }
  for(const [index,[title,caption,paragraphs]] of blogs.entries()){
    const [[existing]]=await db.execute('SELECT id FROM home_content WHERE kind=? AND title=?',['blog',title]);if(existing)continue;
    const body=paragraphs.flatMap((text,i)=>i===1||i===3?[{type:'paragraph',text},{type:'image',url:'',caption:'Add your own project photo'}]:[{type:'paragraph',text}]);
    const [result]=await db.execute('INSERT INTO home_content (kind,title,caption,cover_url,media,body,active,sort_order) VALUES (?,?,?,?,?,?,1,?)',['blog',title,caption,'','[]',JSON.stringify(body),10+index*40]);
    created.push({id:result.insertId,kind:'blog',title,placeholderPhotos:3});
  }
  console.log(JSON.stringify({created,originalSampleText:true,photos:'Placeholders for admin upload'}));
}finally{await db.end();}
