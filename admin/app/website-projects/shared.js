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

/** Reads a photo as base64, optimizing it when it exceeds the storage budget. */
export async function encodeImage(file,{maxBytes=maxImageBytes,outputType='image/jpeg'}={}){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){
    throw Error(file.name+': choose a JPEG, PNG or WebP image.');
  }
  let blob=file;
  if(file.size>maxBytes){
    const bitmap=await createImageBitmap(file);
    const canvas=document.createElement('canvas');
    const sides=maxBytes<maxImageBytes?[3200,2560,1920,1600,1200,800]:[3200,2560,1920,1600];
    try{
      for(const side of sides){
        const scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));
        canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
        blob=await new Promise(resolve=>canvas.toBlob(resolve,outputType,0.86));
        if(blob&&blob.size<=maxBytes)break;
      }
    }finally{
      bitmap.close();
      canvas.width=0;
      canvas.height=0;
    }
    if(!blob||blob.size>maxBytes)throw Error(file.name+' could not be optimized for upload.');
  }
  const bytes=new Uint8Array(await blob.arrayBuffer());
  let binary='';
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary);
}
