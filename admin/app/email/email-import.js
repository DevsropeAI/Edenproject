export function parseCsv(text){
  text=text.replace(/^\uFEFF/,'');
  const first=text.split(/\r?\n/,1)[0],delimiter=(first.match(/;/g)?.length??0)>(first.match(/,/g)?.length??0)?';':',';
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(c===delimiter&&!quoted){row.push(cell);cell='';}
    else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}
    else cell+=c;
    if(rows.length>20001)throw Error('Import no more than 20,000 data rows at a time.');
    if(row.length>100)throw Error('The file has too many columns.');
  }
  if(quoted)throw Error('CSV has an unclosed quoted field.');
  if(cell||row.length){row.push(cell);rows.push(row);}
  return rows.filter(row=>row.some(c=>String(c??'').trim()));
}
export function contactsFromSheet(rows,{hasHeader=true,emailColumn=0,nameColumn=-1,companyColumn=-1}={}){
  const data=rows.slice(hasHeader?1:0).filter(row=>row.some(c=>String(c??'').trim()));
  if(data.length>20000)throw Error('Import no more than 20,000 data rows at a time.');
  return data.map(row=>({email:String(row[emailColumn]??'').trim(),name:nameColumn<0?'':String(row[nameColumn]??'').trim().slice(0,160),company:companyColumn<0?'':String(row[companyColumn]??'').trim().slice(0,160)}));
}
export function defaultColumns(rows){
  const headers=(rows[0]??[]).map(c=>String(c??'').toLowerCase().replace(/[^a-z]/g,''));
  return {hasHeader:headers.some(h=>['email','emailaddress','emailid'].includes(h)),emailColumn:Math.max(0,headers.findIndex(h=>['email','emailaddress','emailid'].includes(h))),nameColumn:headers.findIndex(h=>['name','fullname','contactname'].includes(h)),companyColumn:headers.findIndex(h=>['company','business','companyname','businessname'].includes(h))};
}
export function validateXlsxBudget(buffer){
  const view=new DataView(buffer);let end=-1;
  for(let i=buffer.byteLength-22;i>=Math.max(0,buffer.byteLength-65557);i--)if(view.getUint32(i,true)===0x06054b50){end=i;break;}
  if(end<0)throw Error('Choose a valid .xlsx workbook.');
  const entries=view.getUint16(end+10,true);let offset=view.getUint32(end+16,true),expanded=0;
  if(entries>2000||offset>buffer.byteLength)throw Error('Workbook is too large or complex.');
  for(let i=0;i<entries;i++){
    if(offset+46>buffer.byteLength||view.getUint32(offset,true)!==0x02014b50)throw Error('Invalid workbook archive.');
    if(view.getUint16(offset+8,true)&1)throw Error('Password-protected workbooks are not supported.');
    expanded+=view.getUint32(offset+24,true);
    if(expanded>64*1024*1024)throw Error('Workbook expands beyond 64 MB. Export a smaller contact sheet.');
    offset+=46+view.getUint16(offset+28,true)+view.getUint16(offset+30,true)+view.getUint16(offset+32,true);
  }
}
