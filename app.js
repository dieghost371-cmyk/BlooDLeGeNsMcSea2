// Firebase-ready BloodLegensMC site. Add your Firebase web config below.
const firebaseConfig={apiKey:'AIzaSyDIaT4VD2rzaGqsDv_RxGm_IYnX4OiJeXA',authDomain:'bloodlegen-5e51c.firebaseapp.com',projectId:'bloodlegen-5e51c',storageBucket:'bloodlegen-5e51c.firebasestorage.app',messagingSenderId:'130652097903',appId:'1:130652097903:web:e6fbbca95927cbe5486c9a',measurementId:'G-1Y2V69S719'};
const ADMIN_PASSWORD='GHOST123';
const REACTIONS=['👍','❤️','🔥'];
const configuredIntent=!firebaseConfig.apiKey.startsWith('PASTE_');
let configured=false;
let auth,db,currentUser;
let adminUnlocked=false; // true once the correct admin password has been entered on admin.html
let fb=null; // holds the imported firebase functions once loaded

const $=id=>document.getElementById(id);
function escapeHtml(s){return (s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]))}
function isAdmin(){return adminUnlocked}

// ---------- Load Firebase without letting a network/CDN failure break the rest of the page ----------
async function loadFirebase(){
  if(!configuredIntent)return false;
  try{
    const [{initializeApp},authMod,fsMod]=await Promise.all([
      import('https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js')
    ]);
    const app=initializeApp(firebaseConfig);
    auth=authMod.getAuth(app);
    db=fsMod.getFirestore(app);
    fb={
      GoogleAuthProvider:authMod.GoogleAuthProvider,
      signInWithPopup:authMod.signInWithPopup,
      signInWithRedirect:authMod.signInWithRedirect,
      getRedirectResult:authMod.getRedirectResult,
      signInAnonymously:authMod.signInAnonymously,
      signOut:authMod.signOut,
      onAuthStateChanged:authMod.onAuthStateChanged,
      collection:fsMod.collection,
      addDoc:fsMod.addDoc,
      deleteDoc:fsMod.deleteDoc,
      doc:fsMod.doc,
      setDoc:fsMod.setDoc,
      getDoc:fsMod.getDoc,
      updateDoc:fsMod.updateDoc,
      increment:fsMod.increment,
      onSnapshot:fsMod.onSnapshot,
      query:fsMod.query,
      orderBy:fsMod.orderBy,
      limit:fsMod.limit,
      serverTimestamp:fsMod.serverTimestamp
    };
    configured=true;
    return true;
  }catch(e){
    console.error('Firebase failed to load — continuing in offline/demo mode.',e);
    configured=false;
    return false;
  }
}

// ---------- Login button(s) — present on every page's nav ----------
function login(){
  if(!configured){alert('Google Login is not available right now (Firebase did not load, or the config in app.js is not set).');return Promise.resolve()}
  return fb.signInWithPopup(auth,new fb.GoogleAuthProvider()).then(r=>{currentUser=r.user}).catch(e=>{
    if(['auth/popup-blocked','auth/operation-not-supported-in-this-environment','auth/popup-closed-by-user','auth/cancelled-popup-request'].includes(e.code)){
      return fb.signInWithRedirect(auth,new fb.GoogleAuthProvider());
    }
    alert(e.message);
  });
}
function logout(){if(configured)fb.signOut(auth).catch(e=>alert(e.message))}
function wireLoginButtons(){
  document.querySelectorAll('#loginBtn,#loginBtn2').forEach(btn=>{btn.addEventListener('click',login)});
  document.querySelectorAll('#navUser').forEach(el=>{el.addEventListener('click',logout)});
}
function setLoginButtonsState(signedIn,name){
  document.querySelectorAll('#loginBtn').forEach(b=>{b.style.display=signedIn?'none':'';b.textContent='Google Login';});
  document.querySelectorAll('#navUser').forEach(el=>{
    if(signedIn){el.style.display='';el.textContent=(name||'Signed in')+' ⏻';el.title='Click to sign out';}
    else{el.style.display='none';el.textContent='';}
  });
  document.querySelectorAll('#loginBtn2').forEach(b=>{b.style.display=signedIn?'none':'';b.textContent='Sign in with Google';});
}

// ---------- Vote page ----------
function localVotes(){return JSON.parse(localStorage.getItem('bl_votes')||'[]')}
function renderVotes(v){
  const list=$('voteList');
  if(!list)return;
  list.innerHTML=v.length?v.slice(0,20).map(x=>`<div class="voteItem"><b>${escapeHtml(x.name)}</b><span class="stars">★★★★★</span></div>`).join(''):'<p class="muted">No votes yet.</p>';
}
function initVotePageStatic(){
  const voteBtn=$('voteBtn');
  if(!voteBtn)return;
  renderVotes(localVotes());
  voteBtn.onclick=async()=>{
    const name=$('mcName').value.trim();
    if(!name){$('voteMsg').textContent='Enter your Minecraft name first.';return}
    if(configured&&currentUser){
      try{
        await fb.addDoc(fb.collection(db,'votes'),{name,userId:currentUser.uid,createdAt:fb.serverTimestamp()});
        $('voteMsg').textContent='Vote recorded!';
      }catch(e){$('voteMsg').textContent='Could not save vote: '+e.message}
    }else{
      const v=localVotes();v.unshift({name});localStorage.setItem('bl_votes',JSON.stringify(v));renderVotes(v);
      $('voteMsg').textContent=configured?'Login with Google to sync votes publicly.':'Demo vote saved on this device. Add Firebase config to make votes public.';
    }
    $('mcName').value='';
  };
}
let voteUnsub=null;
function initVotePageLive(){
  if(!$('voteList'))return;
  if(voteUnsub){voteUnsub();voteUnsub=null}
  if(configured){
    voteUnsub=fb.onSnapshot(fb.query(fb.collection(db,'votes'),fb.orderBy('createdAt','desc'),fb.limit(30)),snap=>{
      const v=[];snap.forEach(d=>v.push(d.data()));renderVotes(v);
    });
  }
}

// ---------- Community / chat page ----------
function renderMessages(snap){
  const box=$('messages');
  if(!box)return;
  box.innerHTML='';
  snap.forEach(d=>{
    const x=d.data();
    box.innerHTML+=`<div class="message"><b>${escapeHtml(x.name||'Member')}</b> <small>${x.createdAt?.toDate?x.createdAt.toDate().toLocaleTimeString():''}</small><div>${escapeHtml(x.text||'')}</div></div>`;
  });
}
function initCommunityPageStatic(){
  const sendBtn=$('sendBtn');
  if(!sendBtn)return;
  const chatText=$('chatText');
  sendBtn.onclick=async()=>{
    if(!configured||!currentUser)return;
    const text=chatText.value.trim();
    if(!text)return;
    sendBtn.disabled=true;
    try{
      await fb.addDoc(fb.collection(db,'messages'),{text,name:currentUser.displayName||currentUser.email,uid:currentUser.uid,createdAt:fb.serverTimestamp()});
      chatText.value='';
    }finally{sendBtn.disabled=false}
  };
  chatText.addEventListener('keydown',e=>{if(e.key==='Enter')sendBtn.click()});
}
let msgUnsub=null;
function initCommunityPageLive(){
  if(!$('sendBtn'))return;
  if(msgUnsub){msgUnsub();msgUnsub=null}
  if(configured){
    msgUnsub=fb.onSnapshot(fb.query(fb.collection(db,'messages'),fb.orderBy('createdAt','asc'),fb.limit(100)),renderMessages);
  }
}

// ---------- Site settings (server IP/port, background photo, contact note) ----------
function applyBackground(url){
  if(!url)return;
  document.querySelectorAll('.banner').forEach(img=>{img.src=url});
}
function applyLogo(url){
  if(!url)return;
  document.querySelectorAll('.siteLogo').forEach(img=>{img.src=url});
}
const TEXT_FIELDS=[['javaIpVal','javaIp','Coming Soon'],['bedrockIpVal','bedrockIp','Coming Soon'],['portVal','port','Coming Soon'],['subHome','subHome',null],['subVote','subVote',null],['subCommunity','subCommunity',null],['subAnnouncements','subAnnouncements',null],['subContact','subContact',null]];
const INPUT_FIELDS=['javaIp','bedrockIp','port','backgroundUrl','logoUrl','ghostPhoto','dexterPhoto','contactNote','subHome','subVote','subCommunity','subAnnouncements','subContact'];
function applySettingsToPage(s){
  if(!s)return;
  TEXT_FIELDS.forEach(([elId,key,fallback])=>{
    const el=$(elId);
    if(!el)return;
    if(fallback!==null){el.textContent=s[key]||fallback}
    else if(s[key]){el.textContent=s[key]}
  });
  if($('contactNote')){
    if(s.contactNote){$('contactNote').textContent=s.contactNote;$('contactNote').style.display='';}
    else{$('contactNote').style.display='none';}
  }
  if(s.backgroundUrl)applyBackground(s.backgroundUrl);
  if(s.logoUrl)applyLogo(s.logoUrl);
  if(s.ghostPhoto&&$('contactGhostPhoto'))$('contactGhostPhoto').src=s.ghostPhoto;
  if(s.dexterPhoto&&$('contactDexterPhoto'))$('contactDexterPhoto').src=s.dexterPhoto;
  const inputMap={javaIp:'settJavaIp',bedrockIp:'settBedrockIp',port:'settPort',backgroundUrl:'settBackground',logoUrl:'settLogo',ghostPhoto:'settGhostPhoto',dexterPhoto:'settDexterPhoto',contactNote:'settContactNote',subHome:'settSubHome',subVote:'settSubVote',subCommunity:'settSubCommunity',subAnnouncements:'settSubAnnouncements',subContact:'settSubContact'};
  Object.entries(inputMap).forEach(([key,elId])=>{
    const el=$(elId);
    if(el&&document.activeElement!==el)el.value=s[key]||'';
  });
}
function localSettings(){return JSON.parse(localStorage.getItem('bl_settings')||'null')}
let settingsUnsub=null;
function initSiteSettingsLive(){
  if(settingsUnsub){settingsUnsub();settingsUnsub=null}
  if(configured){
    settingsUnsub=fb.onSnapshot(fb.doc(db,'settings','site'),snap=>{
      applySettingsToPage(snap.exists()?snap.data():null);
    });
  }else{
    applySettingsToPage(localSettings());
  }
}
async function saveSettingsFields(fieldIds,msgElId,btn){
  const data={};
  fieldIds.forEach(([elId,key])=>{if($(elId))data[key]=$(elId).value.trim()});
  const msg=$(msgElId);
  if(configured){
    if(!isAdmin()){msg.textContent='Unlock the admin panel with the password first.';return}
    if(!currentUser||currentUser.isAnonymous!==true){msg.textContent='Not signed in — make sure Anonymous sign-in is enabled in Firebase Console and rules are published.';return}
    btn.disabled=true;
    try{
      await fb.setDoc(fb.doc(db,'settings','site'),{...data,updatedAt:fb.serverTimestamp()},{merge:true});
      msg.textContent='Saved!';
    }catch(e){msg.textContent='Could not save: '+e.message}
    finally{btn.disabled=false}
  }else{
    const merged={...(localSettings()||{}),...data};
    localStorage.setItem('bl_settings',JSON.stringify(merged));
    applySettingsToPage(merged);
    msg.textContent='Saved on this device (Firebase not connected, so this is not public yet).';
  }
}
function initAdminSettingsForm(){
  const saveBtn=$('saveSettingsBtn');
  if(!saveBtn)return;
  saveBtn.onclick=()=>saveSettingsFields([['settJavaIp','javaIp'],['settBedrockIp','bedrockIp'],['settPort','port']],'settingsMsg',saveBtn);
  const logosBtn=$('saveLogosBtn');
  if(logosBtn)logosBtn.onclick=()=>saveSettingsFields([['settBackground','backgroundUrl'],['settLogo','logoUrl'],['settGhostPhoto','ghostPhoto'],['settDexterPhoto','dexterPhoto']],'logosMsg',logosBtn);
  const textsBtn=$('saveTextsBtn');
  if(textsBtn)textsBtn.onclick=()=>saveSettingsFields([['settContactNote','contactNote'],['settSubHome','subHome'],['settSubVote','subVote'],['settSubCommunity','subCommunity'],['settSubAnnouncements','subAnnouncements'],['settSubContact','subContact']],'textsMsg',textsBtn);
}

// ---------- Announcements (public list + reactions) ----------
function localAnnouncements(){return JSON.parse(localStorage.getItem('bl_announcements')||'[]')}
function reactionsBar(id,reactions,forManage){
  if(forManage)return '';
  return `<div class="reactions" data-id="${id}">${REACTIONS.map(e=>`<button class="reactBtn" data-emoji="${e}" data-id="${id}">${e} <span>${(reactions&&reactions[e])||0}</span></button>`).join('')}</div>`;
}
function renderAnnouncementItems(items){
  const box=$('announcementsList');
  if(!box)return;
  box.innerHTML=items.length?items.map(x=>`<div class="announcement">${x.imageUrl?`<img class="annImg" src="${escapeHtml(x.imageUrl)}" alt="" onerror="this.style.display='none'">`:''}<div class="announcementHead"><b>${escapeHtml(x.title||'Announcement')}</b><small>${x.createdAtText||''}</small></div><p>${escapeHtml(x.text||'')}</p>${reactionsBar(x.id,x.reactions,!x.id)}</div>`).join(''):'<p class="muted">No announcements yet.</p>';
  box.querySelectorAll('.reactBtn').forEach(btn=>{
    btn.onclick=async()=>{
      if(!configured){alert('Reactions need Firebase to be connected.');return}
      if(!currentUser){await login();if(!currentUser)return}
      const id=btn.dataset.id,emoji=btn.dataset.emoji;
      btn.disabled=true;
      try{
        await fb.updateDoc(fb.doc(db,'announcements',id),{[`reactions.${emoji}`]:fb.increment(1)});
      }catch(e){console.error(e)}
      finally{btn.disabled=false}
    };
  });
}
function renderAnnouncementsSnap(snap){
  const items=[];
  snap.forEach(d=>{const x=d.data();items.push({...x,id:d.id,createdAtText:x.createdAt?.toDate?x.createdAt.toDate().toLocaleString():''})});
  renderAnnouncementItems(items);
}
let annUnsub=null;
function initAnnouncementsPageLive(){
  const box=$('announcementsList');
  if(!box)return;
  if(annUnsub){annUnsub();annUnsub=null}
  if(configured){
    annUnsub=fb.onSnapshot(fb.query(fb.collection(db,'announcements'),fb.orderBy('createdAt','desc'),fb.limit(50)),renderAnnouncementsSnap);
  }else{
    renderAnnouncementItems(localAnnouncements());
  }
}

// ---------- Auth state (affects nav + community + vote + admin pages) ----------
function initAuth(){
  if(!configured)return;
  fb.getRedirectResult(auth).catch(e=>console.error('Redirect sign-in error:',e));
  fb.onAuthStateChanged(auth,u=>{
    currentUser=u;
    const userInfo=$('userInfo');
    const chatText=$('chatText');
    const sendBtn=$('sendBtn');
    if(u){
      const name=u.displayName||u.email;
      if(userInfo)userInfo.innerHTML=`<p>Signed in as <b>${escapeHtml(name)}</b></p>`;
      if(chatText)chatText.disabled=false;
      if(sendBtn)sendBtn.disabled=false;
      setLoginButtonsState(true,name.split(' ')[0]);
    }else{
      if(userInfo)userInfo.innerHTML='';
      if(chatText)chatText.disabled=true;
      if(sendBtn)sendBtn.disabled=true;
      setLoginButtonsState(false,null);
    }
    updateAdminAccountNote();
    initManageListLive();
    initManageContactsLive();
  });
}
function updateAdminAccountNote(){
  const note=$('adminAccountNote');
  if(!note)return;
  if(!adminUnlocked){note.textContent='';return}
  if(!configured){note.textContent='Unlocked (offline demo mode — changes save on this device only).';note.style.color='#ffb020';return}
  if(currentUser&&currentUser.isAnonymous===true){note.textContent='Unlocked ✓ — you can post, delete, and edit settings.';note.style.color='#4caf50';}
  else if(currentUser){note.textContent='Signed in with a different session — reload the page and unlock with the password again.';note.style.color='#ffb020';}
  else{note.textContent='Unlocking… one moment.';note.style.color='#ffb020';}
}

// ---------- Admin password gate (client-side lock before showing the panel) ----------
function initAdminPasswordGate(){
  const pwBtn=$('pwBtn');
  if(!pwBtn)return;
  const pwGate=$('pwGate');
  const adminContent=$('adminContent');
  const unlock=async()=>{
    const val=$('pwInput').value;
    if(val===ADMIN_PASSWORD){
      pwGate.style.display='none';
      adminContent.style.display='';
      adminUnlocked=true;
      if(configured&&(!currentUser||currentUser.isAnonymous!==true)){
        try{
          if(currentUser)await fb.signOut(auth);
          await fb.signInAnonymously(auth);
        }catch(e){
          console.error('Anonymous sign-in failed:',e);
          $('adminAccountNote').textContent='Could not start an admin session ('+e.code+'). In Firebase Console, enable Authentication → Sign-in method → Anonymous, then reload this page.';
          $('adminAccountNote').style.color='#ff6682';
          return;
        }
      }
      updateAdminAccountNote();
      initManageListLive();
      initManageContactsLive();
    }else{
      $('pwMsg').textContent='Wrong password.';
    }
  };
  pwBtn.onclick=unlock;
  $('pwInput').addEventListener('keydown',e=>{if(e.key==='Enter')unlock();});
}

// ---------- Admin: post announcement ----------
function initAdminPostForm(){
  const postBtn=$('postBtn');
  if(!postBtn)return;
  postBtn.onclick=async()=>{
    const title=$('annTitle').value.trim();
    const text=$('annText').value.trim();
    const imageUrl=$('annImageUrl').value.trim();
    if(!text){$('postMsg').textContent='Write an announcement first.';return}
    postBtn.disabled=true;
    try{
      if(configured){
        if(!currentUser||currentUser.isAnonymous!==true){$('postMsg').textContent='Still unlocking… try again in a second (or reload the page).';return}
        const reactions={};REACTIONS.forEach(e=>reactions[e]=0);
        await fb.addDoc(fb.collection(db,'announcements'),{title,text,imageUrl,reactions,createdAt:fb.serverTimestamp()});
        $('postMsg').textContent='Posted!';
      }else{
        const list=localAnnouncements();
        list.unshift({title,text,imageUrl,createdAtText:new Date().toLocaleString()});
        localStorage.setItem('bl_announcements',JSON.stringify(list));
        $('postMsg').textContent='Posted on this device (Firebase not connected, so this is not public yet).';
      }
      $('annTitle').value='';$('annText').value='';$('annImageUrl').value='';
    }catch(e){$('postMsg').textContent='Could not post: '+e.message}
    finally{postBtn.disabled=false}
  };
}

// ---------- Admin: manage/delete announcements ----------
let manageUnsub=null;
function renderManageList(items){
  const box=$('manageList');
  if(!box)return;
  box.innerHTML=items.length?items.map(x=>`<div class="manageItem" data-id="${x.id}"><div><b>${escapeHtml(x.title||'Announcement')}</b><small>${x.createdAtText||''}</small><p>${escapeHtml((x.text||'').slice(0,80))}${(x.text||'').length>80?'…':''}</p></div><button class="btn ghost delBtn" data-id="${x.id}">Delete</button></div>`).join(''):'<p class="muted">No announcements yet.</p>';
  box.querySelectorAll('.delBtn').forEach(btn=>{
    btn.onclick=async()=>{
      if(!confirm('Delete this announcement?'))return;
      if(!currentUser||currentUser.isAnonymous!==true){alert('Not signed in — make sure Anonymous sign-in is enabled in Firebase Console (Authentication → Sign-in method) and the Firestore rules are published.');return}
      btn.disabled=true;
      try{
        await fb.deleteDoc(fb.doc(db,'announcements',btn.dataset.id));
      }catch(e){alert('Could not delete: '+e.message);btn.disabled=false}
    };
  });
}
function initManageListLive(){
  const box=$('manageList');
  if(!box)return;
  if(manageUnsub){manageUnsub();manageUnsub=null}
  if(!configured){box.innerHTML='<p class="muted">Connect Firebase to manage announcements.</p>';return}
  if(!isAdmin()){box.innerHTML='<p class="muted">Enter the correct admin password above.</p>';return}
  manageUnsub=fb.onSnapshot(fb.query(fb.collection(db,'announcements'),fb.orderBy('createdAt','desc'),fb.limit(50)),snap=>{
    const items=[];
    snap.forEach(d=>{const x=d.data();items.push({...x,id:d.id,createdAtText:x.createdAt?.toDate?x.createdAt.toDate().toLocaleString():''})});
    renderManageList(items);
  });
}

// ---------- Extra contact cards (added from admin) ----------
function localContacts(){return JSON.parse(localStorage.getItem('bl_contacts')||'[]')}
function renderDynamicContacts(items){
  const box=$('dynamicContacts');
  if(!box)return;
  box.innerHTML=items.map(x=>`<a class="contactCard" href="${escapeHtml(x.link||'#')}" target="_blank" rel="noopener"><img src="${escapeHtml(x.photoUrl||'')}" alt="${escapeHtml(x.name||'')}" onerror="this.style.opacity=0"><div><b>${escapeHtml(x.name||'Contact')}</b><span>${escapeHtml(x.subtitle||'')}</span><em>CLICK PHOTO</em></div></a>`).join('');
}
let contactsUnsub=null;
function initContactsPageLive(){
  const box=$('dynamicContacts');
  if(!box)return;
  if(contactsUnsub){contactsUnsub();contactsUnsub=null}
  if(configured){
    contactsUnsub=fb.onSnapshot(fb.query(fb.collection(db,'contacts'),fb.orderBy('createdAt','asc'),fb.limit(50)),snap=>{
      const items=[];snap.forEach(d=>items.push({...d.data(),id:d.id}));
      renderDynamicContacts(items);
    });
  }else{
    renderDynamicContacts(localContacts());
  }
}
function initAdminAddContactForm(){
  const addBtn=$('addContactBtn');
  if(!addBtn)return;
  addBtn.onclick=async()=>{
    const name=$('contactName').value.trim();
    const photoUrl=$('contactPhotoUrl').value.trim();
    const subtitle=$('contactSubtitle').value.trim();
    const link=$('contactLink').value.trim();
    if(!name||!photoUrl||!link){$('addContactMsg').textContent='Name, Photo URL, and Link are required.';return}
    addBtn.disabled=true;
    try{
      if(configured){
        if(!isAdmin()){$('addContactMsg').textContent='Unlock the admin panel with the password first.';return}
        if(!currentUser||currentUser.isAnonymous!==true){$('addContactMsg').textContent='Not signed in — make sure Anonymous sign-in is enabled and rules are published.';return}
        await fb.addDoc(fb.collection(db,'contacts'),{name,photoUrl,subtitle,link,createdAt:fb.serverTimestamp()});
        $('addContactMsg').textContent='Contact added!';
      }else{
        const list=localContacts();
        list.push({name,photoUrl,subtitle,link});
        localStorage.setItem('bl_contacts',JSON.stringify(list));
        renderDynamicContacts(list);
        $('addContactMsg').textContent='Added on this device (Firebase not connected, so this is not public yet).';
      }
      $('contactName').value='';$('contactPhotoUrl').value='';$('contactSubtitle').value='';$('contactLink').value='';
    }catch(e){$('addContactMsg').textContent='Could not add: '+e.message}
    finally{addBtn.disabled=false}
  };
}
function renderManageContacts(items){
  const box=$('manageContactsList');
  if(!box)return;
  box.innerHTML=items.length?items.map(x=>`<div class="manageItem" data-id="${x.id}"><div><b>${escapeHtml(x.name||'Contact')}</b><small>${escapeHtml(x.subtitle||'')}</small></div><button class="btn ghost delBtn" data-id="${x.id}">Delete</button></div>`).join(''):'<p class="muted">No extra contacts yet.</p>';
  box.querySelectorAll('.delBtn').forEach(btn=>{
    btn.onclick=async()=>{
      if(!confirm('Delete this contact?'))return;
      if(!currentUser||currentUser.isAnonymous!==true){alert('Not signed in — make sure Anonymous sign-in is enabled and rules are published.');return}
      btn.disabled=true;
      try{await fb.deleteDoc(fb.doc(db,'contacts',btn.dataset.id))}
      catch(e){alert('Could not delete: '+e.message);btn.disabled=false}
    };
  });
}
let manageContactsUnsub=null;
function initManageContactsLive(){
  const box=$('manageContactsList');
  if(!box)return;
  if(manageContactsUnsub){manageContactsUnsub();manageContactsUnsub=null}
  if(!configured){box.innerHTML='<p class="muted">Connect Firebase to manage contacts.</p>';return}
  if(!isAdmin()){box.innerHTML='<p class="muted">Enter the correct admin password above.</p>';return}
  manageContactsUnsub=fb.onSnapshot(fb.query(fb.collection(db,'contacts'),fb.orderBy('createdAt','asc'),fb.limit(50)),snap=>{
    const items=[];snap.forEach(d=>items.push({...d.data(),id:d.id}));
    renderManageContacts(items);
  });
}

// ---------- Boot ----------
(async function boot(){
  wireLoginButtons();
  initVotePageStatic();
  initCommunityPageStatic();
  initAdminPasswordGate();
  initAdminPostForm();
  initAdminSettingsForm();
  initAdminAddContactForm();
  applySettingsToPage(localSettings());
  renderAnnouncementItems(localAnnouncements());
  renderDynamicContacts(localContacts());
  await loadFirebase();
  initAuth();
  initVotePageLive();
  initCommunityPageLive();
  initAnnouncementsPageLive();
  initSiteSettingsLive();
  initContactsPageLive();
})();
