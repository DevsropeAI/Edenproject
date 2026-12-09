const fail=message=>{throw Object.assign(new Error(message),{status:400});};
export function quotationItems(input){
  if(!Array.isArray(input)||input.length<1||input.length>50)fail('Add between 1 and 50 quotation services.');
  const items=input.map(item=>{
    if(!item||typeof item.name!=='string'||!item.name.trim()||item.name.trim().length>160)fail('Enter a service name under 160 characters.');
    if(!Number.isSafeInteger(item.priceCents)||item.priceCents<1||item.priceCents>100000000)fail('Each service price must be between CAD 0.01 and 1,000,000.00.');
    return {name:item.name.trim(),priceCents:item.priceCents};
  });
  const totalCents=items.reduce((sum,item)=>sum+item.priceCents,0);
  if(totalCents>100000000)fail('The quotation total cannot exceed CAD 1,000,000.00.');
  return {items,totalCents,currency:'CAD'};
}
