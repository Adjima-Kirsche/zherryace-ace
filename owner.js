(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const repo = '/repos/Adjima-Kirsche/zherryace-ace';
  let token = '', snapshot, editing = null, busy = false, previewUrl, timer;
  const managed = /^images\/works\/[0-9a-f-]{36}\.(jpg|png|webp)$/;
  const fields = ['title','category','year','medium','description'];
  function message(text, error=false) {
    $('status').textContent = text;
    $('status').className = error ? 'error' : '';
  }
  function lock() {
    clearTimeout(timer);
    $('draftList').replaceChildren();
    token = ''; snapshot = null; $('key').value = '';
    thumbnails.forEach(url=>URL.revokeObjectURL(url)); thumbnails.clear();
    $('studio').hidden = $('logout').hidden = true;
    $('login').hidden = false;
    $('list').replaceChildren();
    reset(); $('profileEditor').reset(); $('profilePreview').removeAttribute('src'); if(profileObjectUrl) URL.revokeObjectURL(profileObjectUrl); profileObjectUrl=null;
  }
  function touch() {
    clearTimeout(timer);
    if (token) timer = setTimeout(() => {
      if (busy) return touch();
      token = ''; $('key').value = ''; $('studio').hidden = $('logout').hidden = true;
      $('login').hidden = false;
      message('เซสชันหมดเวลา กรุณาเข้าใหม่ก่อนบันทึก',true);
    }, 30*60*1000);
  }
  async function api(path, method='GET', body) {
    if (!token) throw Error('กรุณาเข้า Studio อีกครั้ง');
    const response = await fetch('https://api.github.com'+path, {
      method, cache:'no-store', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
      headers:{Authorization:'Bearer '+token, Accept:'application/vnd.github+json',
        ...(body ? {'Content-Type':'application/json'} : {})},
      body:body ? JSON.stringify(body) : undefined
    });
    if (!response.ok) {
      const errors = {401:'Token ไม่ถูกต้องหรือหมดอายุ',403:'ตรวจสิทธิ์ Contents ของ Token และข้อจำกัด GitHub',404:'ตรวจว่าเลือกคลัง zherryace-ace ไว้ใน Token',409:'มีการแก้ไขซ้อนกัน กรุณาโหลดหน้าใหม่',422:'GitHub ไม่รับการเปลี่ยนแปลง กรุณาตรวจเวอร์ชันล่าสุดก่อนลองใหม่'};
      const step = path.endsWith('/git/blobs') ? 'อัปโหลดไฟล์ภาพ' :
        path.endsWith('/git/trees') ? 'เตรียมไฟล์สำหรับบันทึก' :
        path.endsWith('/git/commits') ? 'สร้างรายการบันทึก' :
        method === 'PATCH' ? 'เผยแพร่ไปยัง main' : 'อ่านข้อมูล';
      const detail = response.headers.get('x-accepted-github-permissions');
      throw Error(step + ' ไม่สำเร็จ (HTTP ' + response.status + ') · ' + (errors[response.status] || 'GitHub ปฏิเสธคำขอ') +
        (detail ? ' · สิทธิ์ที่ GitHub ระบุ: ' + detail : ''));
    }
    return response.json();
  }
  async function load() {
    const me = await api('/user');
    if (me.login.toLowerCase() !== 'adjima-kirsche') throw Error('บัญชีนี้ไม่มีสิทธิ์จัดการ');
    const repository = await api(repo);
    if (repository.owner.id !== me.id || !repository.permissions?.push) throw Error('ต้องใช้บัญชีเจ้าของที่มีสิทธิ์เขียน');
    const head = (await api(repo+'/git/ref/heads/main')).object.sha;
    const [commit,file] = await Promise.all([api(repo+'/git/commits/'+head),api(repo+'/contents/data.js?ref='+head)]);
    const blob = file.content ? file : await api(repo+'/git/blobs/'+file.sha);
    const src = new TextDecoder().decode(Uint8Array.from(atob(blob.content),c=>c.charCodeAt(0)));
    const marker = 'window.DEFAULT_PORTFOLIO_DATA = ';
    if (!src.includes(marker)) throw Error('รูปแบบ data.js เปลี่ยนไป หยุดเพื่อป้องกันข้อมูลเดิม');
    const data = JSON.parse(src.slice(src.indexOf(marker)+marker.length).trim().replace(/;$/,''));
    if (!data.profile || !Array.isArray(data.works) || !Array.isArray(data.categories)) throw Error('ข้อมูลเว็บไม่ครบ');
    return {head,tree:commit.tree.sha,data,prefix:src.slice(0,src.indexOf(marker))+marker};
  }
  const workImages=w=>w ? [...new Set([w.image,...(Array.isArray(w.pages)?w.pages:[])].filter(Boolean))] : [];
  async function publish(next,original,file,mangaUploads=[]) {
    const old = snapshot;
    if ((await api(repo+'/git/ref/heads/main')).object.sha !== old.head)
      throw Error('มีการอัปเดตจากที่อื่น กรุณาโหลดหน้าใหม่ก่อนแก้ไข เพื่อไม่ให้เขียนทับงานอื่น');
    const entries = [];
    const entry = (path,values) => entries.push({path,mode:'100644',type:'blob',...values});
    const uploads=[...(file?[{path:next.image,file}]:[]),...mangaUploads];
    for (const upload of uploads) {
      const file=upload.file;
      const encoded = await new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(Error('อ่านรูปไม่ได้'));
        reader.readAsDataURL(file);
      });
      const blob = await api(repo+'/git/blobs','POST',{encoding:'base64',content:encoded});
      entry(upload.path,{sha:blob.sha});
    }
    let works = old.data.works.filter(w => w.id !== original?.id);
    if (next) {
      if (next.featured) works = works.map(w=>({...w,featured:false}));
      works.splice(original ? old.data.works.indexOf(original) : 0,0,next);
    }
    const referenced=new Set(works.flatMap(workImages));
    for(const path of workImages(original)){
      if(managed.test(path)&&old.data.profile.avatar!==path&&!referenced.has(path))entry(path,{sha:null});
    }
    const data = {...old.data,works};
    entry('data.js',{content:old.prefix+JSON.stringify(data,null,2)+';\n'});
    const tree = await api(repo+'/git/trees','POST',{base_tree:old.tree,tree:entries});
    if(tree.sha===old.tree) return message('ข้อมูลยังเหมือนเดิม');
    const commit = await api(repo+'/git/commits','POST',{tree:tree.sha,parents:[old.head],message:!next?'Remove artwork':original?'Update artwork':'Publish artwork'});
    const ref = await api(repo+'/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
    if (ref.object.sha !== commit.sha) throw Error('ตรวจสอบผลการบันทึกใน GitHub ก่อนลองอีกครั้ง');
    snapshot = {...old,head:commit.sha,tree:tree.sha,data};
    reset(); render();
    message('บันทึกใน GitHub แล้ว ✓ รอ GitHub Pages เผยแพร่สักครู่ แล้วรีเฟรชหน้าพอร์ต');
  }
  async function run(action) {
    if (busy) return;
    busy=true; $('layout').inert=true; $('profileEditor').inert=true; $('logout').disabled=$('unlock').disabled=true;
    message('กำลังติดต่อ GitHub…');
    try { await action() }
    catch(e) {message(e instanceof TypeError ? 'ติดต่อ GitHub ไม่สำเร็จ ตรวจสอบรายการใน GitHub ก่อนลองซ้ำ' : e.message,true)}
    finally { busy=false; $('layout').inert=false; $('profileEditor').inert=false; $('logout').disabled=$('unlock').disabled=false;touch() }
  }
  function preview(src) {
    if(previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl=null;
    $('preview').hidden=!src;
    if(src) $('preview').src=src;
    else $('preview').removeAttribute('src');
  }
  let profileObjectUrl;
  function renderProfileEditor(){
    const p=snapshot.data.profile;
    if(profileObjectUrl) URL.revokeObjectURL(profileObjectUrl);
    profileObjectUrl=null;
    $('profileEditor').reset();
    $('profilePreview').src=thumbnails.get(p.avatar)||p.avatar;
    $('profileName').value=p.displayName||'';
    $('profileYears').value=p.yearsActive||'22';
    $('profileBio').value=p.bio||'';
  }
  $('profileFile').onchange=()=>{
    if(profileObjectUrl) URL.revokeObjectURL(profileObjectUrl);
    profileObjectUrl=null;
    const f=$('profileFile').files[0];
    $('profilePreview').src=thumbnails.get(snapshot.data.profile.avatar)||snapshot.data.profile.avatar;
    if(!f)return;
    if(!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>10*1024*1024){
      $('profileFile').value='';message('เลือกรูป JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB',true);return;
    }
    profileObjectUrl=URL.createObjectURL(f);
    $('profilePreview').src=profileObjectUrl;
  };
  $('profileEditor').onsubmit=e=>{
    e.preventDefault();
    if(busy||!token)return;
    run(async()=>{
      const old=snapshot;
      if((await api(repo+'/git/ref/heads/main')).object.sha!==old.head)throw Error('มีการอัปเดตจากที่อื่น กรุณาโหลดหน้าใหม่');
      const profile={...old.data.profile,displayName:$('profileName').value.trim(),yearsActive:$('profileYears').value.trim(),bio:$('profileBio').value.trim()};
      if(!profile.displayName||!profile.yearsActive)throw Error('กรอกชื่อและประสบการณ์ก่อน');
      const entries=[];
      const f=$('profileFile').files[0];
      if(f){
        await $('profilePreview').decode();
        const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(f)});
        const blob=await api(repo+'/git/blobs','POST',{encoding:'base64',content:encoded});
        profile.avatar='images/profile/'+crypto.randomUUID()+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.type]);
        entries.push({path:profile.avatar,mode:'100644',type:'blob',sha:blob.sha});
      }
      const data={...old.data,profile};
      entries.push({path:'data.js',mode:'100644',type:'blob',content:old.prefix+JSON.stringify(data,null,2)+';\n'});
      const tree=await api(repo+'/git/trees','POST',{base_tree:old.tree,tree:entries});
      if(tree.sha===old.tree)return message('ข้อมูลยังเหมือนเดิม');
      const commit=await api(repo+'/git/commits','POST',{tree:tree.sha,parents:[old.head],message:'Update artist profile'});
      const ref=await api(repo+'/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
      if(ref.object.sha!==commit.sha)throw Error('ตรวจสอบผลการบันทึกใน GitHub');
      if(f)thumbnails.set(profile.avatar,URL.createObjectURL(f));
      snapshot={...old,head:commit.sha,tree:tree.sha,data};
      renderProfileEditor();
      message('บันทึกโปรไฟล์ใน GitHub แล้ว ✓');
    });
  };
  let currentDraft = null;
  const collectionNames = new Map([
    ['manga', 'หน้ามังงะ / Manga pages'],
    ['ux-ui', 'หน้าจอในโปรเจกต์ / UX/UI Design'],
    ['line-sticker', 'สติกเกอร์ในชุด / LINE Sticker']
  ]);
  let collectionCategory = null;
  let collectionPages=[], pageUrls=[];
  const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
  const validFile=f=>f && extensions[f.type] && f.size>0 && f.size<=10*1024*1024;
  function freshPage(file){
    return {path:'images/works/'+crypto.randomUUID()+'.'+extensions[file.type],file};
  }
  function renderCollectionPages(){
    pageUrls.forEach(u=>URL.revokeObjectURL(u));pageUrls=[];
    const list=$('mangaPages');list.replaceChildren();
    collectionPages.forEach((page,index)=>{
      const row=document.createElement('article'),img=document.createElement('img'),info=document.createElement('div');
      if(page.file){img.src=URL.createObjectURL(page.file);pageUrls.push(img.src)}
      else img.src=thumbnails.get(page.path)||page.path;
      img.alt='Page '+(index+1);
      info.textContent=(collectionCategory==='line-sticker'?'ภาพ ':'หน้า ')+(index+1)+(index===0?' · ปก':'')+(page.file?' · '+page.file.name:'');
      info.append(document.createElement('br'));
      const make=(label,action,disabled=false)=>{
        const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;b.onclick=action;info.append(b);
      };
      make('↑ ขึ้น',()=>{[collectionPages[index-1],collectionPages[index]]=[collectionPages[index],collectionPages[index-1]];renderCollectionPages()},index===0);
      make('↓ ลง',()=>{[collectionPages[index+1],collectionPages[index]]=[collectionPages[index],collectionPages[index+1]];renderCollectionPages()},index===collectionPages.length-1);
      make(collectionCategory==='line-sticker'?'ลบภาพ':'ลบหน้า',()=>{collectionPages.splice(index,1);renderCollectionPages()});
      row.append(img,info);list.append(row);
    });
  }
  function syncCollection(){
    const isCollection=collectionNames.has($('category').value);
    $('mangaPanel').hidden=!isCollection;
    $('singleFileLabel').hidden=isCollection;
    // Owner label has display:block; ensure hidden is respected.
    $('singleFileLabel').style.display=isCollection?'none':'';
    $('singlePreview').hidden=isCollection;
    collectionCategory = isCollection ? $('category').value : null;
    if(isCollection){
      $('collectionHeading').textContent = collectionNames.get(collectionCategory);
      renderCollectionPages();
    }
  }
  function restoreCollection(work,uploads=[],legacyFile=null){
    collectionPages=collectionNames.has(work?.category) ? (Array.isArray(work.pages)&&work.pages.length?work.pages:[work.image]).filter(Boolean).map(path=>({path,file:uploads.find(u=>u.path===path)?.file||(path===work.image?legacyFile:null)||null})) : [];
    syncCollection();
  }
  $('category').onchange=()=>{
    if(!collectionNames.has($('category').value)&&collectionPages.length>0){
      $('category').value=collectionCategory;message('หมวดนี้รองรับภาพเดียว กรุณาลบภาพในชุดออกจากแบบฟอร์มก่อนเปลี่ยนหมวด',true);
    }else if(collectionNames.has($('category').value)&&!collectionCategory&&!collectionPages.length){
      const file=$('file').files[0]||currentDraft?.file;
      if(validFile(file))collectionPages=[freshPage(file)];
      else if(editing?.image)collectionPages=[{path:editing.image,file:null}];
      $('file').value='';
      if(currentDraft)currentDraft.file=null;
    }
    syncCollection();
  };
  $('mangaFiles').onchange=()=>{
    const selected=Array.from($('mangaFiles').files);
    $('mangaFiles').value='';
    if(!selected.length)return;
    if(selected.some(f=>!validFile(f)))return message('ทุกหน้าต้องเป็น JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB',true);
    selected.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'}));
    collectionPages.push(...selected.map(freshPage));
    renderCollectionPages();
  };
  async function checkPage(file){
    const url=URL.createObjectURL(file);
    try{const img=new Image();img.src=url;await img.decode()}
    catch{throw Error('เปิดภาพไม่ได้: '+file.name)}
    finally{URL.revokeObjectURL(url)}
  }
  function drafts(action) {
    return new Promise((resolve,reject)=>{
      const request = indexedDB.open('zherryace-owner-drafts',1);
      request.onupgradeneeded = ()=>request.result.createObjectStore('works',{keyPath:'id'});
      request.onerror = ()=>reject(request.error);
      request.onsuccess = ()=>{
        const db = request.result;
        const tx = db.transaction('works','readwrite');
        const result = action(tx.objectStore('works'));
        tx.oncomplete = ()=>resolve(result.result);
        tx.onabort = ()=>reject(tx.error);
        db.close();
      };
    });
  }
  async function showDrafts() {
    const rows = await drafts(store=>store.getAll());
    if (!token) return;
    $('draftList').replaceChildren();
    $('drafts').hidden = !rows.length;
    for (const row of rows) {
      const line = document.createElement('article');
      const open = document.createElement('button');
      open.textContent = 'เปิดร่าง · ' + row.work.title;
      open.onclick = ()=>{
        const existing = snapshot.data.works.find(w=>w.id===row.work.id);
        if (existing && !row.original) return message('พบผลงานนี้บน GitHub แล้ว ตรวจสอบรายการก่อนบันทึกอีกครั้ง',true);
        if (row.original && JSON.stringify(existing)!==JSON.stringify(row.original))
          return message('ผลงานบนเว็บเปลี่ยนแล้ว กรุณาตรวจสอบก่อนแก้ไข',true);
        reset();
        currentDraft = row;
        editing = existing || null;
        fields.forEach(id=>$(id).value=row.work[id]||'');
        $('tags').value=row.work.tags.join(', ');
        $('featured').checked=row.work.featured;
        $('heading').textContent='แก้ไขร่าง';
        if (row.file) {
          previewUrl=URL.createObjectURL(row.file);
          $('preview').src=previewUrl;
          $('preview').hidden=false;
        } else preview(source(row.work));
        restoreCollection(row.work,row.mangaUploads||[],row.file||null);
        $('heading').scrollIntoView({block:'center'});
      };
      const remove = document.createElement('button');
      remove.textContent='ลบร่าง';
      remove.onclick=async()=>{
        if (!confirm('ลบร่างนี้จากเครื่องหรือไม่?')) return;
        await drafts(store=>store.delete(row.id));
        if(currentDraft?.id===row.id) reset();
        await showDrafts();
      };
      line.append(open,remove);
      $('draftList').append(line);
    }
  }
  function reset() {
    currentDraft = null;
    editing=null; $('editor').reset(); $('year').value=String(new Date().getFullYear());
    $('heading').textContent='เพิ่มผลงาน'; $('save').textContent='บันทึกภาพ';
    preview(''); collectionPages=[];renderCollectionPages();syncCollection();
  }
  const thumbnails = new Map();
  function source(w) {return thumbnails.get(w.image) || w.image}
  function render() {
    const works=snapshot.data.works;
    $('count').textContent='ผลงาน ('+works.length+')';
    $('list').replaceChildren();
    for(const w of works){
      const row=document.createElement('article'), img=document.createElement('img'), info=document.createElement('div');
      img.src=source(w);img.alt=w.title;img.loading='lazy';
      info.textContent=(w.featured?'★ ':'')+w.title+(collectionNames.has(w.category)?' · '+(w.pages?.length||1)+(w.category==='line-sticker'?' ภาพ':' หน้า'):'');
      info.append(document.createElement('br'));
      const edit=document.createElement('button'), del=document.createElement('button');
      edit.textContent='แก้ไข';del.textContent='ลบ';del.className='danger';
      edit.onclick=()=>{
        reset();editing=w;
        fields.forEach(id=>$(id).value=w[id]||'');
        $('featured').checked=!!w.featured;$('tags').value=(w.tags||[]).join(', ');
        $('heading').textContent='แก้ไขผลงาน';$('save').textContent='บันทึกการแก้ไข';
        preview(source(w));restoreCollection(w);$('heading').scrollIntoView({block:'center'});
      };
      del.onclick=()=>{if(confirm('ลบ “'+w.title+'” จากเว็บสาธารณะหรือไม่?'))run(()=>publish(null,w,null))};
      info.append(edit,del);row.append(img,info);$('list').append(row);
    }
  }
  $('unlock').onclick=()=>run(async()=>{
    const key=$('key').value.trim();$('key').value='';
    if(self!==top || !['https://adjima-kirsche.github.io','https://zherryace.in.th'].includes(location.origin)) throw Error('เปิดจากเว็บพอร์ตจริงในแท็บใหม่เท่านั้น');
    if(!key.startsWith('github_pat_')) throw Error('กรุณาใช้ Fine-grained token ของ GitHub');
    token=key;
    try{
      const latest=await load();
      // Exclude this browser after successful owner authentication; no token is stored.
      try { localStorage.setItem('zherryace.visitor.owner.v1','1'); } catch {}
      const resume=snapshot && latest.head===snapshot.head;
      snapshot=latest;
      if(!resume) {
        $('category').replaceChildren(...snapshot.data.categories.filter(c=>c.id!=='all').map(c=>new Option(c.label,c.id)));
        reset();
      }
      render();renderProfileEditor();$('login').hidden=true;$('logout').hidden=$('studio').hidden=false;
      message('ยืนยันบัญชีเจ้าของแล้ว');
      showDrafts().catch(()=>{});
    }catch(e){token='';throw e}
  });
  $('key').onkeydown=e=>{if(e.key==='Enter')$('unlock').click()};
  $('logout').onclick=()=>{lock();message('ออกจากระบบแล้ว')};
  window.addEventListener('pagehide',lock);
  $('cancel').onclick=reset;
  $('file').onchange=()=>{
    const f=$('file').files[0];
    if(currentDraft) currentDraft.file=null;
    preview(editing?source(editing):'');
    if(!f)return;
    if(!['image/png','image/jpeg','image/webp'].includes(f.type)||!f.size||f.size>10*1024*1024){
      $('file').value='';message('เลือกรูป JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB',true);return;
    }
    previewUrl=URL.createObjectURL(f);$('preview').src=previewUrl;$('preview').hidden=false;
    if(!$('title').value)$('title').value=f.name.replace(/\.[^.]+$/,'').slice(0,160);
  };
  $('editor').onsubmit=e=>{
    e.preventDefault();
    if (busy || !token) return;
    run(async()=>{
      const isCollection=collectionNames.has($('category').value);
      const f=isCollection?null:($('file').files[0] || currentDraft?.file);
      if(!isCollection&&!f&&!editing) throw Error('เลือกรูปที่จะเผยแพร่ก่อน');
      if(isCollection&&!collectionPages.length)throw Error('เพิ่มภาพอย่างน้อยหนึ่งภาพ');
      const next=editing?{...editing}:{id:currentDraft?.work.id || crypto.randomUUID()};
      fields.forEach(id=>next[id]=$(id).value.trim());
      if(!next.title)throw Error('ใส่ชื่อผลงานก่อน');
      next.tags=$('tags').value.split(',').map(t=>t.trim()).filter(Boolean);
      next.featured=$('featured').checked;
      if(f){
        try {await $('preview').decode()} catch {throw Error('เปิดไฟล์ภาพไม่ได้ กรุณาเลือกรูปใหม่')}
        const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.type];
        next.image='images/works/'+crypto.randomUUID()+'.'+ext;
      }
      let mangaUploads=[];
      if(isCollection){
        next.pages=collectionPages.map(p=>p.path);
        next.image=next.pages[0];
        mangaUploads=collectionPages.filter(p=>p.file).map(p=>({path:p.path,file:p.file}));
        for(const u of mangaUploads)await checkPage(u.file);
      }else delete next.pages;
      const draft = {id:currentDraft?.id || next.id,work:next,original:editing,file:f,mangaUploads};
      $('save').textContent='กำลังบันทึก…';
      try {
        if(f) thumbnails.set(next.image,URL.createObjectURL(f));
        for(const u of mangaUploads){if(!thumbnails.has(u.path))thumbnails.set(u.path,URL.createObjectURL(u.file))}
        await publish(next,editing,f,mangaUploads);
      } catch (error) {
        currentDraft=draft;
        try {
          await drafts(store=>store.put(draft));
          await showDrafts();
        } catch {
          throw Error('ยังยืนยันการบันทึกไม่ได้ โปรดเปิดหน้านี้ไว้ · '+error.message);
        }
        throw Error('เก็บร่างในเครื่องแล้ว · '+error.message);
      } finally {
        $('save').textContent=editing?'บันทึกการแก้ไข':'บันทึกภาพ';
      }
      if (typeof indexedDB !== 'undefined') {
        await drafts(store=>store.delete(draft.id)).then(showDrafts).catch(()=>{});
      }
    });
  };
})();
