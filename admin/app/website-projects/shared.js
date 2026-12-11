// Helpers shared by the website-project admin screens (client side).
export const maxImageBytes=5*1024*1024;

export const imageUrl=(kind,id)=>'/website-projects/image?'+kind+'='+id;

/** Category label like "Interior › Kitchens". */
export function categoryLabel(categories,id){
  const category=categories.find(item=>item.id===id);
  if(!category)return 'No category';
  const parent=category.parentId&&categories.find(item=>item.id===category.parentId);
  return parent?parent.name+' › '+category.name:category.name;
}

/** Main categories, each followed by its subcategories. */
export function grouped(categories){
  return categories.filter(item=>!item.parentId).map(main=>({
    main,subs:categories.filter(item=>item.parentId===main.id)
  }));
}

/** Reads a file as base64. Images over 5 MB are scaled down to a JPEG first. */
export async function encodeImage(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){
    throw Error(file.name+': choose a JPEG, PNG or WebP image.');
  }
  let blob=file;
  if(file.size>maxImageBytes){
    const bitmap=await createImageBitmap(file);
    for(const side of [3200,2560,1920,1600]){
      const scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.round(bitmap.width*scale);
      canvas.height=Math.round(bitmap.height*scale);
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.86));
      if(blob&&blob.size<=maxImageBytes)break;
    }
    if(!blob||blob.size>maxImageBytes)throw Error(file.name+' is too large. Choose an image up to 5 MB.');
  }
  const bytes=new Uint8Array(await blob.arrayBuffer());
  let binary='';
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary);
}
