const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export function validateRequestLocation(value){
  if(!value||typeof value.address!=='string'||value.address.trim().length<3||value.address.length>1000||!value.pin||typeof value.pin.latitude!=='number'||!Number.isFinite(value.pin.latitude)||Math.abs(value.pin.latitude)>90||typeof value.pin.longitude!=='number'||!Number.isFinite(value.pin.longitude)||Math.abs(value.pin.longitude)>180)fail(400,'Enter the project address and select its map pin.');
  return {address:value.address.trim(),pin:{latitude:value.pin.latitude,longitude:value.pin.longitude}};
}
export async function customerRequestLocation({method,user,run,read}){
  if(user?.role!=='customer')fail(403,'Switch to customer mode.');
  if(method==='GET'){
    const [row]=await run('SELECT details FROM preferences WHERE user_id=?',user.id);
    const preferences=typeof row?.details==='string'?JSON.parse(row.details):row?.details??{};
    let location=preferences.requestLocation;
    if(!location){
      const [booking]=await run('SELECT details FROM bookings WHERE customer_id=? ORDER BY id DESC LIMIT 1',user.id);
      const details=typeof booking?.details==='string'?JSON.parse(booking.details):booking?.details;
      location=details?.property;
    }
    try{return {location:validateRequestLocation(location)};}
    catch(error){if(error.status===400)return {location:null};throw error;}
  }
  if(method!=='POST')fail(405,'Method not allowed.');
  const location=validateRequestLocation(await read());
  const patch=JSON.stringify({requestLocation:location});
  await run('INSERT INTO preferences (user_id,details) VALUES (?,?) ON DUPLICATE KEY UPDATE details=JSON_MERGE_PATCH(details,?)',user.id,patch,patch);
  return {saved:true,location};
}
