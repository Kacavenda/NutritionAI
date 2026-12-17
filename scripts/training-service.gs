// Standalone Apps Script, advanced Google Sheets v4 service. No user credentials in source.
// Run upariTelefon manually in the private editor. Never share the execution log.
function upariTelefon() {
  const p = PropertiesService.getScriptProperties();
  const code = Utilities.getUuid().replace(/-/g, '').slice(0,16);
  p.setProperties({pair: digest_(code), expires: String(Date.now() + 600000)});
  console.log('NutritionAI · važi 10 minuta · ' + code);
}
function opozoviTelefon() {
  PropertiesService.getScriptProperties().deleteAllProperties();
}
function digest_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8));
}
function require_(value,reason) {
  if (!value) throw new Error(reason || 'mapping');
}
function result_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    require_(e.postData.length < 64000,'request');
    const d = JSON.parse(e.postData.contents);
    const p = PropertiesService.getScriptProperties();
    if (d.action === 'pair') {
      require_(lock.tryLock(3000),'busy');
      require_(Number(p.getProperty('expires')) > Date.now() && typeof d.code === 'string' &&
        /^[0-9a-f]{16}$/.test(d.code) && p.getProperty('pair') === digest_(d.code),'auth');
      const token = Utilities.getUuid() + Utilities.getUuid();
      p.deleteAllProperties();
      p.setProperty('device',digest_(token));
      return result_({ok:true,token:token});
    }
    require_(typeof d.token === 'string' && d.token.length === 72 && p.getProperty('device') === digest_(d.token),'auth');
    require_(/^[A-Za-z0-9_-]{20,100}$/.test(d.id),'request');
    require_(lock.tryLock(5000),'busy');
    require_(p.getProperty('device') === digest_(d.token),'auth');
    const key='allow.'+d.id;
    if (d.action === 'disable') {
      p.deleteProperty(key);
      return result_({ok:true});
    }
    require_(['enable','write','reset'].includes(d.action),'request');
    const enabled = p.getProperty(key);
    if (d.action !== 'enable') require_(enabled && enabled === d.grant,'disabled');
    if (d.action === 'reset') return resetWorkout_(p,d);
    d.resetting=false;
    const table = readTable_(d);
    const checked = checkTarget_(table,d);
    if (d.action === 'enable') {
      const grant=Utilities.getUuid();
      p.setProperty(key,grant);
      return result_({ok:true,grant:grant});
    }
    const changes = cells_(d,checked);
    const mirror = canFillLoad_(d,checked);
    if (changes.length) Sheets.Spreadsheets.batchUpdate({requests: changes},d.id);
    // Check the new LOAD against the confirmed number, not the old plan snapshot.
    const after = checkTarget_(readTable_(d),d);
    if(mirror) require_((after.cell(d.row,25).userEnteredValue||{}).numberValue===d.result.kg,'verify');
    require_(cells_(d,after).length === 0,'verify');
    rememberSet_(p,d,checked,mirror,changes);
    return result_({ok:true,row:d.row,sheet:d.sheet,id:d.id,kind:d.kind,
      loadStatus:mirror?'confirmed':d.kind==='set'?'preserved':undefined});
  } catch (e) {
    const code = /^(auth|mapping|busy|request|disabled|conflict|verify|formula)$/.test(e.message) ? e.message : 'access';
    return result_({ok:false,code:code});
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
function readTable_(d) {
  require_(typeof d.sheet === 'string' && /^(week|nedelja|nedjelja|tjedan|sedmica|w)\s*#?\s*\d{1,2}(\s+[^'!]{1,40})?$/i.test(d.sheet));
  require_([d.header,d.row,d.exerciseRow].every(Number.isSafeInteger) &&
    d.header>1 && d.row<=3000 && d.header<d.exerciseRow && d.exerciseRow<=d.row && d.row-d.header<=90);
  const range="'"+d.sheet+"'!A"+(d.header-1)+":BG"+d.row;
  const response = Sheets.Spreadsheets.get(d.id,{ranges:[range],
    fields:'spreadsheetId,sheets(properties(sheetId,title,hidden),merges,data(startRow,startColumn,rowMetadata(hiddenByUser,hiddenByFilter),columnMetadata(hiddenByUser,hiddenByFilter),rowData(values(formattedValue,userEnteredValue,effectiveValue,effectiveFormat(numberFormat),dataValidation))))'});
  require_(response.spreadsheetId===d.id && response.sheets.length===1);
  return response.sheets[0];
}
function numericText_(v) {
  const s=String(v??'').trim().replace(',','.');
  return /^\d+(?:\.\d+)?$/.test(s) ? String(Number(s)) : s;
}
function sheetNumber_(cell) {
  const value=(cell.userEnteredValue||{}).numberValue ?? (cell.effectiveValue||{}).numberValue;
  return numericText_(value ?? (cell.userEnteredValue||{}).stringValue ?? cell.formattedValue);
}
function checkTarget_(t,d) {
  const g=t.data[0], start=d.header-1, sheet=t.properties;
  require_(sheet.title===d.sheet && !sheet.hidden && Number.isInteger(sheet.sheetId) &&
    (g.startRow||0)===start-1 && !g.startColumn);
  const cell=(r,c)=>(((g.rowData||[])[r-start]||{}).values||[])[c-1]||{};
  const val=(r,c)=>String(cell(r,c).formattedValue||'').trim();
  const hidden=m=>m && (m.hiddenByUser||m.hiddenByFilter);
  const visible=r=>!hidden((g.rowMetadata||[])[r-start]);
  require_(visible(start) && visible(d.header) && visible(d.exerciseRow) && visible(d.row));
  require_(val(start,5)==='TRENER' && val(start,44)==='KLIJENT');
  const labels={5:'EXERCISE',20:'S',23:'R',25:'LOAD',28:'RPE',44:'S',47:'R',49:'LOAD',51:'RPE',53:'FEEDBACK'};
  for (const k in labels) require_(val(d.header,Number(k)).toUpperCase()===labels[k]);
  require_((t.merges||[]).some(m=>m.startRowIndex===start-1 && m.endRowIndex===start &&
      m.startColumnIndex===43 && m.endColumnIndex===59));
  require_(typeof d.exercise==='string' && d.exercise.length>0 && val(d.exerciseRow,5)===d.exercise);
  for(let i=d.header+1;i<=d.row;i++) {
    require_(!/^(TRENER|EXERCISE)$/i.test(val(i,5)) && val(i,44)!=='KLIJENT');
    if(i!==d.row || d.kind!=='day') require_(!/^NOTES/i.test(val(i,5)));
    if(i>d.exerciseRow && d.kind!=='day') require_(!val(i,5));
  }
  if(d.kind==='day') {
    require_(/^NOTES:$/i.test(val(d.row,5)) && /^FEEDBACK CELOKUPNOG TRENINGA:$/i.test(val(d.row,44)));
  } else {
    require_(Number(val(d.row,20))===d.count && val(d.row,23).replace(/-/g,'–')===d.reps.replace(/-/g,'–'));
    const kg=sheetNumber_(cell(d.row,25));
    if(d.kind!=='exercise' && !d.resetting) require_(kg===numericText_(d.load) ||
      (d.kind==='set' && d.mirrorLoad===true && !d.load && d.result && kg===String(d.result.kg)),'conflict');
    if(d.kind==='exercise') require_(d.row===d.exerciseRow);
  }
  return {id:sheet.sheetId, cell:cell, visible:visible, grid:g, merges:t.merges||[]};
}
// Every confirmed visible set row can seed a truly empty coach LOAD, including
// accessory exercises. Never replace a prescription or even a blank formula.
function canFillLoad_(d,t) {
  if(d.kind!=='set'||d.mirrorLoad!==true||d.load!==''||typeof d.loadRange!=='string'||
    !d.result||!Array.isArray(d.before)||d.before.length!==4||
    d.before.slice(1).some(v=>numericText_(v)!=='')) return false;
  const cell=t.cell(d.row,25);
  if(Object.keys(cell.userEnteredValue||{}).length || Object.keys(cell.effectiveValue||{}).length ||
    sheetNumber_(cell)) return false;
  const clean=s=>String(s||'').trim().toLowerCase().replace(/[,]/g,'.').replace(/[–—−]/g,'-').replace(/\s+/g,'');
  const header=clean(t.cell(d.header,16).formattedValue);
  const range=clean(t.cell(d.row,16).formattedValue);
  if(!['rep/loadrange','loadrange'].includes(header) || range!==clean(d.loadRange)) return false;
  const merged=(row,col,end)=>t.merges.some(m=>m.startRowIndex===row-1 &&
    m.endRowIndex===row && m.startColumnIndex===col-1 && m.endColumnIndex===end);
  require_(merged(d.header-1,5,43) && merged(d.header,25,27) && merged(d.row,25,27) &&
    merged(d.header,16,19) && merged(d.row,16,19));
  for(const i of [15,16,17,18,24,25,26]) {
    const meta=(t.grid.columnMetadata||[])[i]||{};
    require_(!meta.hiddenByUser && !meta.hiddenByFilter);
  }
  return true;
}
function cells_(d,t) {
  // One-based allowlist only. The caller can never choose arbitrary columns or ranges.
  let cols,values;
  if(d.kind==='set') {
    const v=d.result;
    require_(v && Number.isInteger(v.count) && v.count>0 && v.count<=d.count &&
      Number.isInteger(v.reps) && v.reps>=1 && v.reps<=1000 && Number.isFinite(v.kg) && v.kg>=0 && v.kg<=2000 &&
      (v.rpe===null || Number.isFinite(v.rpe) && v.rpe>=1 && v.rpe<=10),'request');
    cols=[44,47,49,51]; values=[v.count,v.reps,v.kg,v.rpe];
  } else {
    require_((d.kind==='exercise'||d.kind==='day') && typeof d.text==='string' &&
      d.text.trim().length && d.text.length<=1500,'request');
    cols=[d.kind==='day'?50:53]; values=[d.text];
  }
  require_(Array.isArray(d.before) && d.before.length===cols.length,'request');
  if(canFillLoad_(d,t)) {
    cols.push(25);
    values.push(d.result.kg);
  }
  const requests=[];
  for(let i=0;i<cols.length;i++) {
    const col=cols[i], cell=t.cell(d.row,col), entered=cell.userEnteredValue||{};
    const meta=(t.grid.columnMetadata||[])[col-1]||{};
    require_(!meta.hiddenByUser && !meta.hiddenByFilter && !cell.dataValidation);
    const merge=t.merges.find(m=>m.startRowIndex<=d.row-1 && m.endRowIndex>=d.row &&
        m.startColumnIndex<=col-1 && m.endColumnIndex>=col);
    require_(merge && merge.startRowIndex===d.row-1 && merge.startColumnIndex===col-1 &&
       merge.endColumnIndex===(col===25?27:d.kind==='set'?col+1:59) && (d.kind!=='set'||merge.endRowIndex===d.row));
    require_(!entered.formulaValue,'formula');
    const old=d.kind==='set'?sheetNumber_(cell):String(cell.formattedValue||'').trim();
    const normal=v=>d.kind==='set'?numericText_(v):String(v??'').trim();
    const value=values[i];
    const format=(cell.effectiveFormat||{}).numberFormat||{};
    const fixRpe=col===51 && typeof value==='number' && !!format.type &&
      (format.type!=='NUMBER' || String(cell.formattedValue||'').replace(',','.')!==String(value));
    if(old===normal(value) && !fixRpe) continue;
    require_(old===normal(value) || old===normal(col===25?d.load:d.before[i]),'conflict');
    const data=value===null?{}:{userEnteredValue:typeof value==='number'?{numberValue:value}:{stringValue:value}};
    // Clear only the incompatible format, retaining borders, alignment and colors.
    if(fixRpe) data.userEnteredFormat={};
    requests.push({updateCells:{range:{sheetId:t.id,startRowIndex:d.row-1,endRowIndex:d.row,
      startColumnIndex:col-1,endColumnIndex:col},rows:[{values:[data]}],fields:fixRpe?'userEnteredValue,userEnteredFormat.numberFormat':'userEnteredValue'}});
  }
  return requests;
}
// Only the verified writer can establish the original count and a mirrored value.
// No spreadsheet URL, feedback or token is stored. Keys expire logically on re-pair.
function receiptKey_(d,t,w) {
  return 'set.'+digest_(JSON.stringify([d.id,t.id,d.sheet,w,d.header,d.row,d.exerciseRow,d.exercise]));
}
function rememberSet_(p,d,t,mirror,changes) {
  if (d.kind!=='set'||!validWorkout_(d.workout)) return;
  const key=receiptKey_(d,t,d.workout);
  const receipt=JSON.parse(p.getProperty(key)||'null')||{};
  if (mirror) {
    receipt.kg=d.result.kg;
    receipt.range=d.loadRange;
  }
  if (receipt.count===undefined && changes.some(c=>c.updateCells.range.startColumnIndex===43)) {
    const before=t.cell(d.row,44).userEnteredValue||{};
    if (Number.isSafeInteger(before.numberValue)) receipt.count=before.numberValue;
    else if (!Object.keys(before).length && !sheetNumber_(t.cell(d.row,44))) receipt.count=null;
  }
  if(Object.keys(receipt).length) p.setProperty(key,JSON.stringify(receipt));
}
function validWorkout_(s) {
  return typeof s==='string' && /^[A-Za-z0-9_-]{1,100}$/.test(s);
}
function resetWorkout_(p,d) {
  require_(d.confirmReset===true && validWorkout_(d.workout) && Array.isArray(d.entries) &&
    d.entries.length>0 && d.entries.length<=181,'request');
  const seen=new Set();
  const items=d.entries.map(e=>{
    require_(e && ['set','exercise','day'].includes(e.kind) && Number.isSafeInteger(e.row) &&
      Number.isSafeInteger(e.exerciseRow) && e.exerciseRow>d.header && e.row>=e.exerciseRow &&
      Array.isArray(e.values) && e.values.length===(e.kind==='set'?4:1),'request');
    const id=e.kind+'-'+e.row;
    require_(!seen.has(id),'request');
    seen.add(id);
    return {...e,header:d.header,sheet:d.sheet,resetting:true};
  });
  const scope={id:d.id,sheet:d.sheet,header:d.header,row:Math.max(...items.map(e=>e.row)),exerciseRow:items[0].exerciseRow};
  const keys=[], loads=[];
  const build=(table,verify)=>{
    const requests=[];
    for(const e of items) {
      const t=checkTarget_(table,e);
      const row=e.row;
      const clear=(col,expected,restore=null)=>{
        const cell=t.cell(row,col),value=cell.userEnteredValue||{};
        const meta=(t.grid.columnMetadata||[])[col-1]||{};
        require_(!meta.hiddenByUser && !meta.hiddenByFilter && !cell.dataValidation);
        const end=col===25?27:col>=53||col===50?59:col+1;
        require_(t.merges.some(m=>m.startRowIndex===row-1 && m.startColumnIndex===col-1 &&
          m.endColumnIndex===end && (e.kind!=='set'||m.endRowIndex===row)));
        require_(!value.formulaValue,'formula');
        if (!Object.keys(value).length && !sheetNumber_(cell)) {
          require_(!verify || restore===null,'verify');
          return;
        }
        const actual=typeof expected==='string'?value.stringValue:value.numberValue;
        if (restore!==null && actual===restore) return;
        require_(expected!==null && actual===expected,'conflict');
        require_(!verify,'verify');
        const next=restore===null?{}:{userEnteredValue:{numberValue:restore}};
        requests.push({updateCells:{range:{sheetId:t.id,startRowIndex:row-1,endRowIndex:row,
          startColumnIndex:col-1,endColumnIndex:col},rows:[{values:[next]}],fields:'userEnteredValue'}});
      };
      if(e.kind!=='set') {
        require_(typeof e.values[0]==='string' && e.values[0].trim().length>0,'request');
        clear(e.kind==='day'?50:53,e.values[0]);
        continue;
      }
      const [count,reps,kg,rpe]=e.values;
      require_(Number.isInteger(count) && count>0 && count<=e.count && Number.isInteger(reps) &&
        reps>0 && Number.isFinite(kg) && (rpe===null||Number.isFinite(rpe)),'request');
      const key=receiptKey_({...e,id:d.id},t,d.workout);
      const receipt=JSON.parse(p.getProperty(key)||'{}');
      if(!verify) keys.push(key);
      if(receipt.count!==undefined) clear(44,count,receipt.count);
      clear(47,reps);
      clear(49,kg);
      clear(51,rpe);
      // A receipt belongs to this file, tab, workout, exercise and exact row.
      // Never infer ownership from equality of athlete and coach kilograms.
      if(Number.isFinite(receipt.kg)) {
        const load=t.cell(row,25);
        if((load.userEnteredValue||{}).numberValue===receipt.kg) {
          const empty={...t,cell:(r,c)=>r===row && c===25?{}:t.cell(r,c)};
          if(canFillLoad_({...e,load:'',loadRange:receipt.range,mirrorLoad:true,result:{count},before:['','','','']},empty)){
            clear(25,receipt.kg);
            if(!verify) loads.push(row);
          }
        }
      }
    }
    return requests;
  };
  const changes=build(readTable_(scope),false);
  if(changes.length) Sheets.Spreadsheets.batchUpdate({requests:changes},d.id);
  build(readTable_(scope),true);
  for (const key of keys) p.deleteProperty(key);
  return result_({ok:true,action:'reset',id:d.id,sheet:d.sheet,header:d.header,workout:d.workout,loads});
}
