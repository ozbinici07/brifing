(function(){
  'use strict';
  const fold = value => String(value ?? '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').trim();
  const hasValue = value => value !== null && value !== undefined && value !== '';
  const districts = new Set('bodrum dalaman datca fethiye kavaklidere koycegiz marmaris mentese milas ortaca seydikemer ula yatagan'.split(' '));

  function section(title, rows) {
    const districtColumn = rows[0].findIndex(value => fold(value)==='ilce');
    if (districtColumn<0) return {title,rows};
    const districtRows = rows.slice(1).filter(row => districts.has(fold(row[districtColumn])));
    if (districtRows.length<2 || title && !fold(title).includes('ilce') && title!=='Excel') return {title,rows};
    const values = new Set(districtRows.map(row=>JSON.stringify(row.filter((_,index)=>index!==districtColumn))));
    if (values.size>1) return {title,rows};
    const remainder = rows.filter(row=>!districtRows.includes(row));
    return remainder.length>1 ? {title,rows:remainder} : null;
  }

  async function read(files) {
    const tables = [];
    const names = new Set();
    for (const file of files) {
      if (file.size>20_000_000) throw Error('Excel dosyası 20 MB sınırını aşıyor.');
      const sheets = await window.BrifingExcel.readWorkbook(file);
      for (const sheet of sheets) {
        if (sheet.state==='hidden'||sheet.state==='veryHidden') continue;
        const rows = sheet.rows.filter(row=>row?.some(hasValue)).map(row=>Array.from(row,value=>hasValue(value)?value:null));
        if (!rows.length) continue;
        if (rows.some(row=>row.some(value=>typeof value==='string'&&/^#(?:REF!|DIV\/0!|VALUE!|N\/A|NAME\?|NUM!|NULL!)$/.test(value)))) {
          throw Error(sheet.name+' sekmesinde Excel hata hücresi var.');
        }
        const metadata = rows[0][0]==='SGB_RAPOR_V1';
        const title = metadata ? String(rows.shift()[1]||sheet.name).trim() : sheet.name;
        if(names.has(fold(title)))throw Error('Birden fazla sekmede aynı rapor adı var: '+title);
        names.add(fold(title));
        const sections = [];
        if (metadata) {
          let heading='', block=[];
          function addSection() {
            if(!block.length)return;
            const parsed=section(heading,block);
            if(parsed)sections.push(parsed);
            block=[];
          }
          for(const row of rows){
            if(row[0]==='SGB_TABLO'){addSection();heading=String(row[1]||'');}
            else block.push(row);
          }
          addSection();
        } else {
          const parsed=section('Excel',rows);
          if(parsed)sections.push({...parsed,title:''});
        }
        const table={id:String(tables.length+1),title,sheet:sheet.name,sections,source:file.name};
        if(JSON.stringify(table).length>220_000)throw Error(title+' sekmesi çok büyük. Tabloyu birden fazla Excel sekmesine bölün.');
        if(sections.length)tables.push(table);
      }
    }
    if(!tables.length)throw Error('Seçilen Excel dosyalarında aktarılabilir tablo bulunamadı.');
    if(tables.length>350)throw Error('Bir dönemde en fazla 350 tablo yüklenebilir.');
    return tables;
  }
  window.SgbPortal={read};
})();
