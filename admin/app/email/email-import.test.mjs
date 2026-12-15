import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {crc32} from 'node:zlib';
import readExcelFile from 'read-excel-file/node';
const source=await readFile(new URL('./email-import.js',import.meta.url),'utf8');
const {parseCsv,contactsFromSheet,defaultColumns,validateXlsxBudget}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

test('CSV handles quoted names, commas, escaped quotes and Windows line endings',()=>{
  const rows=parseCsv('\uFEFFEmail,Name,Company\r\na@example.com,"Doe, Jane","A ""great"" company"\r\n\r\n');
  assert.deepEqual(contactsFromSheet(rows,defaultColumns(rows)),[{email:'a@example.com',name:'Doe, Jane',company:'A "great" company'}]);
  assert.equal(defaultColumns([['E-mail address','Full name']]).emailColumn,0);
  assert.throws(()=>parseCsv('Email\n"unclosed'),/unclosed/);
});
test('headerless and semicolon-separated imports support optional columns',()=>{
  assert.deepEqual(contactsFromSheet(parseCsv('a@example.com\nb@example.com'),{hasHeader:false,emailColumn:0,nameColumn:-1,companyColumn:-1}).map(r=>r.email),['a@example.com','b@example.com']);
  const rows=parseCsv('Name;Email\nAlice;a@example.com');
  assert.deepEqual(contactsFromSheet(rows,defaultColumns(rows))[0],{email:'a@example.com',name:'Alice',company:''});
});

function zip(files){
  const chunks=[],central=[];let offset=0;
  for(const [name,text] of Object.entries(files)){
    const path=Buffer.from(name),data=Buffer.from(text),crc=crc32(data),local=Buffer.alloc(30),header=Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt32LE(crc,14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(path.length,26);
    header.writeUInt32LE(0x02014b50);header.writeUInt16LE(20,4);header.writeUInt16LE(20,6);header.writeUInt32LE(crc,16);header.writeUInt32LE(data.length,20);header.writeUInt32LE(data.length,24);header.writeUInt16LE(path.length,28);header.writeUInt32LE(offset,42);
    chunks.push(local,path,data);central.push(header,path);offset+=local.length+path.length+data.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...chunks,directory,end]);
}
test('a real XLSX workbook parses through the installed Excel reader and maps email columns',async()=>{
  const files={
    '[Content_Types].xml':'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Contacts" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml':'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:B2"/><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Email</t></is></c><c r="B1" t="inlineStr"><is><t>Name</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>alice@example.com</t></is></c><c r="B2" t="inlineStr"><is><t>Alice</t></is></c></row></sheetData></worksheet>'
  };
  const buffer=zip(files),arrayBuffer=buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength);
  validateXlsxBudget(arrayBuffer);
  const sheets=await readExcelFile(buffer,{worker:false});
  assert.equal(sheets[0].sheet,'Contacts');
  assert.equal(contactsFromSheet(sheets[0].data,defaultColumns(sheets[0].data))[0].email,'alice@example.com');
});
test('invalid archives are rejected before Excel parsing',()=>{
  assert.throws(()=>validateXlsxBudget(new ArrayBuffer(12)),/valid/);
  const bytes=zip({'test.xml':'x'}),copy=Buffer.from(bytes),end=copy.length-22;copy.writeUInt16LE(3000,end+10);
  assert.throws(()=>validateXlsxBudget(copy.buffer.slice(copy.byteOffset,copy.byteOffset+copy.byteLength)),/large/);
});
