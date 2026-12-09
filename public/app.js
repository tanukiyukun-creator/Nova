function novaSessionToken(){try{let t=sessionStorage.getItem('novaSessionToken');if(!t){t=localStorage.getItem('novaToken')||'';if(t)sessionStorage.setItem('novaSessionToken',t)}return t}catch{return localStorage.getItem('novaToken')||''}} const $=s=>document.querySelector(s), api=async(path,opt={})=>{const token=novaSessionToken();opt.headers={...(opt.headers||{}),'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=await fetch(path,opt);const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.error||'エラー');e.status=r.status;throw e}return j};
let me=JSON.parse(localStorage.novaUser||'null'), view='home', friends=[], currentChat=null, books=[];
try{const cachedIcon=localStorage.getItem('novaUserIcon');if(me&&!me.icon&&cachedIcon)me.icon=cachedIcon}catch{}
function hasClientRole(role){return me?.role===role||Array.isArray(me?.adminRoles)&&me.adminRoles.includes(role)}
function persistUser(u){
  try{
    const compact={...u};delete compact.icon;
    localStorage.setItem('novaUser',JSON.stringify(compact));
    if(u?.icon)localStorage.setItem('novaUserIcon',u.icon);
    else localStorage.removeItem('novaUserIcon');
  }catch(e){console.warn('Nova user cache could not be saved',e)}
}
const novaIconHtml=()=>'<img class="nova-brand-icon" src="/icon.svg?v=5" alt="">';
const profileFallbackHtml=()=>'<span class="profile-fallback" aria-hidden="true">●</span>';
const avatarHtml=(u,size='')=>{const icon=String(u?.icon||'').trim();const name=String(u?.displayName||u?.lastName||u?.firstName||'メンバー').trim();const initial=esc((name.replace(/\\s+/g,'').slice(0,1)||'👤'));if(!icon)return '<span class="chat-avatar-fallback '+size+'" aria-hidden="true">'+initial+'</span>';return '<img class="chat-avatar '+size+'" src="'+esc(icon)+'" alt="'+esc(name)+'" loading="lazy" onerror="this.onerror=null;this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'chat-avatar-fallback '+size+'\',textContent:'+JSON.stringify(initial)+'}))">'};
const bookIconHtml=()=>'<span class="book-fallback" aria-hidden="true">▤</span>';
const schoolIconHtml=()=>'<span class="school-fallback" aria-hidden="true">⌂</span>';
const esc=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
function toast(x){const d=document.createElement('div');d.className='toast';d.textContent=x;document.body.append(d);setTimeout(()=>d.remove(),2600)}
function setSession(x){
  // Always replace the previous browser account completely.
  me=x.user;
  friends=[];chatRoom='class';chatTarget=null;currentChat=null;
  localStorage.removeItem('novaUserIcon');
  persistUser(me);
  localStorage.setItem('novaToken',x.token);try{sessionStorage.setItem('novaSessionToken',x.token)}catch{}
}
function clearNovaAccountState(){
  let sessionToken='';try{sessionToken=sessionStorage.getItem('novaSessionToken')||''}catch{}
  localStorage.removeItem('novaUser');
  localStorage.removeItem('novaUserIcon');
  try{sessionStorage.removeItem('novaSessionToken')}catch{}
  if(sessionToken&&sessionToken===localStorage.getItem('novaToken'))localStorage.removeItem('novaToken');
  // Chat history belongs to the account/server, so never delete chat caches on logout.
  // Caches are namespaced by user id and therefore cannot leak into another account.
}
function logout(){clearNovaAccountState();me=null;friends=[];chatRoom='class';chatTarget=null;currentChat=null;view='home';render()}
function showBannedScreen(reason='Novaの利用規約により、このアカウントは利用停止されています。'){
  window.novaBanned=true;
  clearNovaAccountState();
  me=null;friends=[];currentChat=null;
  document.body.innerHTML='<div class="auth premium-auth"><div class="authbox glass"><div class="auth-logo"><img class="nova-brand-icon" src="/icon.svg?v=5" alt=""><div>NOVA<small>ACCOUNT STATUS</small></div></div><div class="auth-hero"><small>ACCOUNT BANNED</small><h1>このアカウントはBANされています</h1><p>'+esc(reason)+'</p><p class="sub">このアカウントではNovaを利用できません。</p></div></div></div>';
}
async function render(skipAuthRefresh=false){
  try{
    if(!me)return renderAuth();
    if(!skipAuthRefresh){
      try{me=await api('/api/me');persistUser(me)}
      catch(e){
        if(me?.role==='SUPER_ADMIN')return renderSuperAdmin();
        return logout();
      }
    }
    if(view==='superadmin'&&hasClientRole('SUPER_ADMIN'))return renderSuperAdmin();
    startGlobalChatInbox();
    startGlobalFriendRequests();
    document.body.innerHTML=`<div class="app-shell role-${String(me.role||"STUDENT").toLowerCase()}"><aside class="sidebar glass"><div class="logo"><img class="nova-brand-icon" src="/icon.svg?v=5" alt=""><div><strong>NOVA</strong><small>School Life</small></div></div><div class="side-school">${esc(me.schoolName||'Nova')}</div><div class="role-badge"><span>権限レベル</span><strong>${({STUDENT:"一般ユーザー",CLASS_ADMIN:"クラス管理者",GRADE_ADMIN:"学年管理者",SCHOOL_ADMIN:"学校管理者",SUPER_ADMIN:"SUPER ADMIN"})[me.role]||me.role}</strong></div><nav>${[['home','⌂','ホーム'],['chat','◌','トーク'],['study','◇','学習'],['schedule','◷','予定'],['board','▤','掲示板'],['settings','⋯','設定'],...(hasClientRole('SUPER_ADMIN')?[['superadmin','♜','管理']]:[])].map(x=>`<button class="${view===x[0]?'active':''}" onclick="window.go('${x[0]}')"><b>${x[1]}</b><span>${x[2]}</span></button>`).join('')}</nav><div class="side-bottom"><button class="side-logout" onclick="logout()">↪　ログアウト</button></div></aside><main class="main"><header class="topbar"><div><small>NOVA / SCHOOL LIFE</small><h1>${({home:'ホーム',chat:'トーク',study:'学習',schedule:'予定',board:'掲示板',settings:'設定',superadmin:'管理'})[view]||'ホーム'}</h1></div><div class="top-actions"><div class="avatar">${me.icon?'<img class="avatar" src="'+esc(me.icon)+'">':profileFallbackHtml()}</div></div></header><div id="main"></div></main></div><nav class="mobile-nav glass">${[['home','⌂','ホーム'],['chat','◌','トーク'],['study','◇','学習'],['schedule','◷','予定'],['board','▤','掲示板'],['settings','⋯','設定']].map(x=>`<button onclick="window.go('${x[0]}')"><b>${x[1]}</b><span>${x[2]}</span></button>`).join('')}</nav>`;
    const main=document.querySelector('#main');
    if(!main)throw new Error('ホーム領域の生成に失敗しました');
    await route();
  }catch(e){
    console.error('NOVA_RENDER_ERROR',e);
    const message=esc(e?.stack||e?.message||String(e));
    document.body.innerHTML='<div style="min-height:100vh;background:#07090d;color:#f5f1e8;display:flex;align-items:center;justify-content:center;padding:24px;font-family:system-ui,sans-serif"><div style="width:min(720px,100%);border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:28px;background:#10141c;box-shadow:0 20px 60px rgba(0,0,0,.45)"><div style="font-size:12px;letter-spacing:.16em;opacity:.6">NOVA / RECOVERY</div><h2 style="margin:10px 0">画面の読み込みに失敗しました</h2><p style="opacity:.75">ログインは成功しています。下の「ホームを再表示」を押してください。</p><button onclick="location.reload()" style="margin-top:14px;padding:12px 18px;border:0;border-radius:10px;background:#f4efe5;color:#111;font-weight:700;cursor:pointer">ホームを再表示</button><pre style="white-space:pre-wrap;overflow:auto;opacity:.55;margin-top:18px;font-size:12px">${message}</pre></div></div>';
  }
}
async function renderSuperAdmin(){
  let state={users:[],schools:[],messages:[],friends:[],posts:[],events:[],tasks:[],schedules:[],elections:[],notifications:[],calls:[]};
  try{state=await api('/api/debug/state')}catch(x){document.body.innerHTML=`<div class="auth premium-auth"><div class="authbox glass"><div class="auth-logo"><img class="nova-brand-icon" src="/icon.svg?v=5" alt=""><div>NOVA<small>SYSTEM ADMIN</small></div></div><div class="auth-hero"><small>SUPER ADMIN</small><h1>管理画面を開けませんでした</h1><p>${esc(x.message||'認証セッションを確認してください')}</p><button class="btn alt" onclick="logout()">通常ログインへ</button></div></div></div>`;return}
  const users=Array.isArray(state.users)?state.users:[];
  const schools=Array.isArray(state.schools)?state.schools:[];
  const roleCount=r=>users.filter(u=>u&& (u.role===r||(Array.isArray(u.adminRoles)&&u.adminRoles.includes(r)))).length;
  const recent=[...users].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).slice(0,8);
  document.body.innerHTML=`
    <div class="super-admin-shell">
      <aside class="super-sidebar glass">
        <div class="super-brand"><img class="nova-brand-icon" src="/icon.svg?v=5" alt=""><div><strong>NOVA</strong><small>SYSTEM ADMIN</small></div></div>
        <div class="super-account"><div class="super-avatar"><img class="nova-brand-icon" src="/icon.svg?v=5" alt=""></div><div><b>SUPER ADMIN</b><small>Nova System</small></div></div>
        <nav>
          <button class="super-nav" onclick="superSection('users',this)">♙ <span>ユーザー管理</span></button>
          <button class="super-nav" onclick="superSection('permissions',this)">♜ <span>権限管理</span></button>
          <button class="super-nav" onclick="superSection('elections',this)">◇ <span>管理者選出</span></button>
          <button class="super-nav" onclick="superSection('schools',this)">▦ <span>学校管理</span></button>
          <button class="super-nav" onclick="superSection('content',this)">▤ <span>コンテンツ管理</span></button>
          <button class="super-nav" onclick="superSection('safety',this)">⚠ <span>通報・安全管理</span></button>
          <button class="super-nav" onclick="superSection('system',this)">⚙ <span>システム</span></button>
        </nav>
        <div class="super-side-bottom"><button onclick="window.go('home')">← Novaへ戻る</button><button onclick="logout()">↪ ログアウト</button></div>
      </aside>
      <main class="super-main">
        <header class="super-top">
          <div><div class="super-eyebrow">NOVA / SYSTEM CONTROL</div><h1 id="superTitle">管理者ダッシュボード</h1></div>
          <div class="super-top-actions"><span class="live-dot"></span><span>SUPER ADMIN</span><button class="icon-btn" onclick="renderSuperAdmin()">↻</button></div>
        </header>
        <section id="superContent"></section>
      </main>
    </div>`;
  window.NOVA_SUPER_STATE=state;
  superSection('users');
}
function hasRoleForAdminUI(u,role){return u?.role===role||Array.isArray(u?.adminRoles)&&u.adminRoles.includes(role)}
async function superBan(id){
  const reason=prompt('BAN理由を入力してください（任意）','Novaの利用規約違反');
  if(reason===null)return;
  if(!confirm('このアカウントを利用停止にしますか？'))return;
  try{await api('/api/super/users/'+id+'/ban',{method:'POST',body:JSON.stringify({reason})});toast('アカウントをBANしました');return renderSuperAdmin()}catch(x){toast(x.message)}
}
async function superProfilePrompt(id){
  try{
    const u=await api('/api/super/users/'+encodeURIComponent(id)+'/profile');
    const overlay=document.createElement('div');overlay.className='nova-role-modal';
    overlay.innerHTML=`<div class="nova-role-modal-bg"></div><div class="nova-role-modal-card glass"><div class="eyebrow">USER PROFILE CONTROL</div><h3>ユーザー情報</h3><p>SUPER ADMINのみ変更できます。</p><div class="form-grid"><label>姓<input id="spLast" class="input" value="${esc(u.lastName||'')}"></label><label>名<input id="spFirst" class="input" value="${esc(u.firstName||'')}"></label><label>学年<input id="spGrade" class="input" value="${esc(u.grade||'')}"></label><label>クラス<input id="spClass" class="input" value="${esc(u.className||'')}"></label><label>出席番号<input id="spNo" class="input" value="${esc(u.attendanceNo||'')}"></label><label>パスワード変更<input id="spPass" class="input" type="password" placeholder="変更しない場合は空欄"></label></div><div class="permission-note"><b>パスワード</b><p>現在のパスワードは安全のため閲覧できません。保存時に新しいパスワードへ変更できます。</p></div><div class="nova-role-actions"><button class="btn alt" id="spCancel">キャンセル</button><button class="btn primary-btn" id="spSave">保存</button></div></div>`;
    document.body.append(overlay);const close=()=>overlay.remove();overlay.querySelector('.nova-role-modal-bg').onclick=close;overlay.querySelector('#spCancel').onclick=close;
    overlay.querySelector('#spSave').onclick=async()=>{
      const body={lastName:$('#spLast')?.value,firstName:$('#spFirst')?.value,grade:$('#spGrade')?.value,className:$('#spClass')?.value,attendanceNo:$('#spNo')?.value};
      const pass=String($('#spPass')?.value||'');if(pass)body.password=pass;
      try{await api('/api/super/users/'+encodeURIComponent(id)+'/profile',{method:'PATCH',body:JSON.stringify(body)});close();toast('ユーザー情報を更新しました');await renderSuperAdmin()}catch(x){toast(x.message)}
    };
  }catch(e){toast(e.message||'ユーザー情報を取得できません')}
}
async function superRolePrompt(id){
  const state=window.NOVA_SUPER_STATE||{}; const u=(state.users||[]).find(x=>x.id===id); if(!u)return;
  const current=[...(u.adminRoles||[]),u.role||'STUDENT']; const roles=['CLASS_ADMIN','GRADE_ADMIN','SCHOOL_ADMIN','SUPER_ADMIN'];
  const overlay=document.createElement('div'); overlay.className='nova-role-modal';
  overlay.innerHTML='<div class="nova-role-modal-bg"></div><div class="nova-role-modal-card glass"><div class="eyebrow">PERMISSION CONTROL</div><h3>権限を変更</h3><p>'+esc(u.displayName)+' の権限を選択してください。</p><div class="nova-role-options">'+roles.map(r=>'<label><input type="checkbox" value="'+r+'" '+(current.includes(r)?'checked':'')+'><span>'+r+'</span></label>').join('')+'</div><div class="nova-role-actions"><button class="btn alt" id="roleCancel">キャンセル</button><button class="btn primary-btn" id="roleSave">保存</button></div></div>';
  document.body.append(overlay); const close=()=>overlay.remove(); overlay.querySelector('.nova-role-modal-bg').onclick=close; overlay.querySelector('#roleCancel').onclick=close;
  overlay.querySelector('#roleSave').onclick=async()=>{const selected=[...overlay.querySelectorAll('input:checked')].map(x=>x.value); if(u.id===me?.id&&!selected.includes('SUPER_ADMIN'))return toast('自分のSUPER ADMIN権限は剥奪できません'); try{await api('/api/super/users/'+encodeURIComponent(id)+'/roles',{method:'POST',body:JSON.stringify({roles:selected})});close();toast('権限を更新しました');await renderSuperAdmin()}catch(x){toast(x.message)}};
}
async function superUnban(id){
  if(!confirm('このアカウントのBANを解除しますか？'))return;
  try{await api('/api/super/users/'+id+'/unban',{method:'POST'});toast('BANを解除しました');return renderSuperAdmin()}catch(x){toast(x.message)}
}
function superSection(section,btn){
  document.querySelectorAll('.super-nav').forEach(x=>x.classList.remove('active'));
  if(btn)btn.classList.add('active');
  const state=window.NOVA_SUPER_STATE||{};
  const users=state.users||[],schools=state.schools||[];
  const titles={users:'ユーザー管理',permissions:'権限管理',elections:'管理者選出',schools:'学校管理',content:'コンテンツ管理',safety:'通報・安全管理',system:'システム'};
  const title=$('#superTitle');if(title)title.textContent=titles[section]||titles.users;
  const c=$('#superContent');if(!c)return;
  if(section==='users'){
    c.innerHTML=`<section class="glass super-card"><div class="super-card-head"><div><small>USER DIRECTORY</small><h3>全ユーザー</h3></div><span class="super-count" id="superUserCount">${users.length} USERS</span></div><div class="super-user-tools"><input id="superUserSearch" class="input" placeholder="名前・学校名・学年・クラス・出席番号で検索" autocomplete="off"><select id="superUserStatus" class="input"><option value="all">すべて</option><option value="active">ACTIVE</option><option value="banned">BAN</option></select></div><div class="super-table-wrap"><table class="super-table"><thead><tr><th>ユーザー</th><th>学校</th><th>所属</th><th>権限</th><th>状態</th><th>操作</th></tr></thead><tbody id="superUserRows">${users.map(u=>`<tr data-user-search="${esc([u.displayName,u.schoolName,u.grade,u.className,u.attendanceNo,u.role,...(Array.isArray(u.adminRoles)?u.adminRoles:[])].join(' ')).toLowerCase()}" data-user-status="${u.banned?'banned':'active'}"><td><div class="table-user"><div class="super-mini-avatar">${u.icon?'<img src="'+esc(u.icon)+'">':profileFallbackHtml()}</div><b>${esc(u.displayName)}</b></div></td><td>${esc(u.schoolName)}</td><td>${esc(u.grade)}年 ${esc(u.className)}組 / ${esc(u.attendanceNo)}</td><td><span class="role-pill ${esc(String(u.role||'STUDENT').toLowerCase())}">${esc([u.role||'STUDENT',...(Array.isArray(u.adminRoles)?u.adminRoles:[])].filter((v,i,a)=>a.indexOf(v)===i).join(' / '))}</span></td><td><span class="status-pill ${u.banned?'banned':'active'}">${u.banned?'BAN':'ACTIVE'}</span></td><td><button type="button" class="ban-btn" data-super-action="profile" data-user-id="${esc(String(u.id))}">情報編集</button> <button type="button" class="ban-btn" data-super-action="role" data-user-id="${esc(String(u.id))}">権限変更</button> ${hasRoleForAdminUI(u,'SUPER_ADMIN')?'<span class="protected-label">保護</span>':u.banned?`<button type="button" class="ban-btn unban" data-super-action="unban" data-user-id="${esc(String(u.id))}">BAN解除</button>`:`<button type="button" class="ban-btn" data-super-action="ban" data-user-id="${esc(String(u.id))}">アカウントBAN</button>`}</td></tr>`).join('')}</tbody></table></div></section>`;
    const applyUserFilter=()=>{const q=String($('#superUserSearch')?.value||'').trim().toLowerCase();const status=$('#superUserStatus')?.value||'all';let visible=0;document.querySelectorAll('#superUserRows tr').forEach(r=>{const ok=(!q||String(r.dataset.userSearch||'').includes(q))&&(status==='all'||r.dataset.userStatus===status);r.style.display=ok?'':'none';if(ok)visible++});const count=$('#superUserCount');if(count)count.textContent=visible+' / '+users.length+' USERS'};$('#superUserSearch')?.addEventListener('input',applyUserFilter);$('#superUserStatus')?.addEventListener('change',applyUserFilter);applyUserFilter();
    $('#superUserRows')?.addEventListener('click',e=>{
      const btn=e.target.closest('button[data-super-action][data-user-id]');
      if(!btn||btn.disabled)return;
      const id=btn.dataset.userId;
      const action=btn.dataset.superAction;
      btn.disabled=true;
      Promise.resolve(action==='profile'?superProfilePrompt(id):action==='role'?superRolePrompt(id):action==='ban'?superBan(id):superUnban(id)).finally(()=>{if(btn.isConnected)btn.disabled=false});
    });
  }else if(section==='permissions'){
    const admins=users.filter(u=>(u.role&&u.role!=='STUDENT')||(Array.isArray(u.adminRoles)&&u.adminRoles.length));
    const counts=['SUPER_ADMIN','SCHOOL_ADMIN','GRADE_ADMIN','CLASS_ADMIN'].map(r=>({r,n:admins.filter(u=>u.role===r||(Array.isArray(u.adminRoles)&&u.adminRoles.includes(r))).length}));
    c.innerHTML=`<div class="super-grid">
      <section class="glass super-card span4"><div class="super-card-head"><div><small>PERMISSION CONTROL</small><h3>権限管理</h3></div><span class="super-count">${admins.length} ADMINS</span></div>
        ${counts.map(x=>`<div class="role-row"><b>${x.r}</b><span>${x.n}</span></div>`).join('')}
        <p class="system-copy">ユーザーごとに複数の管理権限を設定できます。権限の付与・変更・剥奪はユーザー一覧から行います。</p>
      </section>
      <section class="glass super-card span4"><div class="super-card-head"><div><small>ADMIN SCOPE</small><h3>管理範囲</h3></div></div>
        <div class="permission-note"><b>CLASS_ADMIN</b><p>所属する学校・学年・クラスを管理。</p></div>
        <div class="permission-note"><b>GRADE_ADMIN</b><p>所属する学校・学年を管理。</p></div>
        <div class="permission-note"><b>SCHOOL_ADMIN</b><p>所属する学校全体を管理。</p></div>
        <div class="permission-note"><b>SUPER_ADMIN</b><p>Nova全体を管理。</p></div>
      </section>
    </div>`;
  }else if(section==='elections'){
    const elections=state.elections||[];
    c.innerHTML=`<div class="super-grid">
      <section class="glass super-card span4"><div class="super-card-head"><div><small>ELECTIONS</small><h3>管理者選出</h3></div><span class="super-count">${elections.length} RECORDS</span></div>
        <div class="permission-note"><b>CLASS_ADMIN</b><p>クラス内の生徒を対象に選出。</p></div>
        <div class="permission-note"><b>GRADE_ADMIN</b><p>学年内のCLASS_ADMINを対象に選出。</p></div>
        <div class="permission-note"><b>SCHOOL_ADMIN</b><p>学校内のGRADE_ADMINを対象に選出。</p></div>
        <p class="system-copy">投票は1週間。自分自身への投票は不可。過半数到達、または最多得票で決定し、同率1位は全員が選出されます。</p>
      </section>
      <section class="glass super-card span4"><div class="super-card-head"><div><small>REELECTION</small><h3>再選・欠員</h3></div></div>
        <div class="permission-note"><b>再選要求</b><p>一般ユーザーの30%以上の要求で再選を開始。</p></div>
        <div class="permission-note"><b>管理者離脱</b><p>管理者が離脱・権限剥奪された場合は必要な再選を自動開始。</p></div>
      </section>
    </div>`;
  }else if(section==='content'){
    c.innerHTML=`<div class="super-grid">
      <section class="glass super-card span4"><div class="super-card-head"><div><small>CONTENT</small><h3>コンテンツ管理</h3></div></div>
        <div class="data-grid">
          <div><b>${(state.posts||[]).length}</b><span>掲示板投稿</span></div>
          <div><b>${(state.events||[]).length}</b><span>行事</span></div>
          <div><b>${(state.tasks||[]).length}</b><span>課題</span></div>
          <div><b>${(state.schedules||[]).length}</b><span>時間割</span></div>
        </div>
        <p class="system-copy">実際の編集操作は、対象となるクラス・学年・学校の管理画面から行います。</p>
      </section>
      <section class="glass super-card span4"><div class="super-card-head"><div><small>LEARNING</small><h3>学習コンテンツ</h3></div></div>
        <div class="permission-note"><b>単語帳</b><p>ターゲット1200・ターゲット1900・鉄壁・いろはにほへと古文単語。</p></div>
        <div class="permission-note"><b>学習機能</b><p>4択・入力・フラッシュカード・リスニング・ディクテーションなど。</p></div>
      </section>
    </div>`;
  }else if(section==='safety'){
    const banned=users.filter(u=>u.banned);
    c.innerHTML=`<div class="super-grid">
      <section class="glass super-card span4"><div class="super-card-head"><div><small>SAFETY</small><h3>通報・安全管理</h3></div><span class="super-count">${banned.length} BANNED</span></div>
        <div class="permission-note"><b>アカウント停止</b><p>規約違反などが確認されたアカウントを停止・解除できます。</p></div>
        <div class="permission-note"><b>クラスからの退出</b><p>不正な所属や荒らしなど、クラス管理上の問題に対応します。</p></div>
        <div class="permission-note"><b>上位管理者への報告</b><p>CLASS_ADMINで対応できない問題はGRADE_ADMIN、SCHOOL_ADMINへエスカレーションします。</p></div>
      </section>
      <section class="glass super-card span4"><div class="super-card-head"><div><small>BANNED USERS</small><h3>利用停止中のユーザー</h3></div></div>
        ${banned.slice(0,20).map(u=>`<div class="super-user-row"><div class="super-mini-avatar">${u.icon?'<img src="'+esc(u.icon)+'">':profileFallbackHtml()}</div><div><b>${esc(u.displayName)}</b><small>${esc(u.schoolName)} · ${esc(u.banReason||'理由未設定')}</small></div><button class="ban-btn unban" onclick="superUnban(${JSON.stringify(u.id)})">BAN解除</button></div>`).join('')||'<div class="super-empty">利用停止中のユーザーはいません</div>'}
      </section>
    </div>`;
  }else if(section==='schools'){
    c.innerHTML=`<section class="glass super-card"><div class="super-card-head"><div><small>SCHOOL DIRECTORY</small><h3>登録学校</h3></div><span class="super-count">${schools.length} SCHOOLS</span></div><div class="school-admin-grid">${schools.map(s=>{const n=users.filter(u=>u.schoolId===s.id).length;return `<div class="school-admin-card"><div class="school-mark">${schoolIconHtml()}</div><div><b>${esc(s.name)}</b><span>${n} users</span></div><i>›</i></div>`}).join('')||'<div class="super-empty">登録学校はありません</div>'}</div></section>`;
  }else if(section==='admins'){
    const admins=users.filter(u=>(u.role&&u.role!=='STUDENT')||(Array.isArray(u.adminRoles)&&u.adminRoles.length));
    c.innerHTML=`<div class="super-grid"><section class="glass super-card span2"><div class="super-card-head"><div><small>ADMINISTRATORS</small><h3>現在の管理者</h3></div></div>${admins.map(u=>`<div class="super-user-row admin-row"><div class="super-mini-avatar">${u.icon?'<img src="'+esc(u.icon)+'">':profileFallbackHtml()}</div><div><b>${esc(u.displayName)}</b><small>${esc(u.schoolName)} · ${esc(u.grade)}年 ${esc(u.className)}組</small></div><em>${esc(u.role)}</em></div>`).join('')||'<div class="super-empty">管理者はいません</div>'}</section><section class="glass super-card span2"><div class="super-card-head"><div><small>CONTROL</small><h3>SUPER ADMIN権限</h3></div></div><div class="permission-note"><b>Nova全体</b><p>学校・ユーザー・管理者・学習・掲示板・行事など、システム全体を監督できます。</p></div><div class="permission-note"><b>選挙</b><p>各学校・学年・クラスの管理者選出状況を確認し、必要に応じて再選挙を開始できます。</p></div></section></div>`;
  }else{
    c.innerHTML=`<div class="super-grid"><section class="glass super-card span2"><div class="super-card-head"><div><small>SYSTEM</small><h3>システム情報</h3></div></div><div class="system-line"><span>サービス</span><b>Nova</b></div><div class="system-line"><span>権限</span><b>SUPER_ADMIN</b></div><div class="system-line"><span>認証</span><b>管理パスワード</b></div><div class="system-line"><span>データベース</span><b>JSON</b></div></section><section class="glass super-card span2"><div class="super-card-head"><div><small>SAFETY</small><h3>重要事項</h3></div></div><p class="system-copy">SUPER ADMINの操作はNova全体に影響します。ユーザーのプライベートな1対1チャットを通常の管理対象として閲覧する設計にはしません。</p><p class="system-copy">管理パスワードはGitHubへ保存せず、サーバー環境変数で管理します。</p></section></div>`;
  }
}
const NOVA_LEGAL_VERSION='1.0'; const NOVA_TERMS_HTML="<div class='legal-doc'><div class='eyebrow'>NOVA / TERMS OF SERVICE</div><h2>Nova 利用規約</h2><p>制定：2026年11月</p><h3>第1条（総則）</h3><p>Novaの利用条件を定めます。</p><h3>第2条（アカウント）</h3><p>正確な情報を登録し、アカウントとパスワードを適切に管理してください。</p><h3>第3条（学校・クラス）</h3><p>登録した学校・学年・クラスに所属します。不正な所属やなりすましは禁止します。</p><h3>第4条（管理者）</h3><p>CLASS_ADMIN、GRADE_ADMIN、SCHOOL_ADMIN、SUPER_ADMINは定められた範囲で管理機能を利用します。</p><h3>第5条（管理者選出）</h3><p>管理者はNova上の投票によって選出される場合があります。</p><h3>第6条（チャット・投稿）</h3><p>嫌がらせ、個人情報の無断公開、なりすまし、他人を傷つける行為は禁止します。</p><h3>第7条（通話・学習）</h3><p>通話内容の無断公開・録音・拡散を禁止します。学習機能は学習支援を目的とし、成績等を保証しません。</p><h3>第8条（禁止事項・利用停止）</h3><p>不正アクセス、サービスへの攻撃、迷惑行為等を禁止します。違反時は利用停止・制限を行うことがあります。</p><h3>第9条（未成年者）</h3><p>Novaは中高生を含む未成年者の利用を想定しています。必要に応じて保護者・学校等に相談して利用してください。</p><h3>第10条（変更・お問い合わせ）</h3><p>規約を変更する場合はNova上で確認できるようにします。問い合わせはNovaが案内する窓口から行ってください。</p><p>※公開前のドラフトです。正式公開前に法的要件等を確認してください。</p></div>"; const NOVA_PRIVACY_HTML="<div class='legal-doc'><div class='eyebrow'>NOVA / PRIVACY POLICY</div><h2>Nova プライバシーポリシー</h2><p>制定：2026年11月</p><h3>第1条（基本方針）</h3><p>利用者の情報を適切に取り扱い、サービス提供と安全確保に必要な範囲で利用します。</p><h3>第2条（取得する情報）</h3><p>学校、学年、クラス、出席番号、氏名、プロフィール画像、パスワード等を取得します。機能に応じてチャット、友達、学習履歴、設定等を保存する場合があります。</p><h3>第3条（利用目的）</h3><p>認証、所属、チャット・通知、学習、管理、安全対策、サービス改善等に利用します。</p><h3>第4条（学校・管理者）</h3><p>権限を持つ管理者が、管理範囲に必要な生徒情報を確認・変更する場合があります。</p><h3>第5条（チャット・通話）</h3><p>チャット等は機能提供、通知、既読管理、安全対策等のために処理します。通話は利用者同士の通信を目的とします。</p><h3>第6条（第三者提供）</h3><p>法令に基づく場合等を除き、個人情報を第三者へ無断で販売・提供しません。</p><h3>第7条（安全管理）</h3><p>パスワード等の認証情報は平文のまま保存しないなど、適切な安全管理を行います。</p><h3>第8条（未成年者）</h3><p>未成年者の利用を想定しています。他人の個人情報を本人の同意なく外部へ公開しないでください。</p><h3>第9条（保存・削除）</h3><p>情報はサービス提供、安全確保、法令上の義務等に必要な期間保存します。削除等の申し出には必要な範囲で対応します。</p><h3>第10条（変更・お問い合わせ）</h3><p>ポリシーを変更する場合はNova上で確認できるようにします。問い合わせはNovaが案内する窓口から行ってください。</p><p>※公開前のドラフトです。実際の運営主体、委託先、保存期間等を確定したうえで正式版を作成してください。</p></div>"; function showLegalDocument(type){const title=type==='terms'?'利用規約':'プライバシーポリシー';const html=type==='terms'?NOVA_TERMS_HTML:NOVA_PRIVACY_HTML;document.body.insertAdjacentHTML('beforeend','<div class="nova-legal-modal" id="novaLegalModal"><div class="nova-legal-bg" onclick="closeLegalDocument()"></div><div class="nova-legal-card glass"><div class="nova-legal-head"><b>'+title+'</b><button type="button" onclick="closeLegalDocument()">×</button></div><div class="nova-legal-body">'+html+'</div></div></div>')} function closeLegalDocument(){document.getElementById('novaLegalModal')?.remove()} function renderAuth(){document.body.innerHTML=`<div class="auth premium-auth"><div class="auth-orb a1"></div><div class="auth-orb a2"></div><div class="authbox glass"><div class="auth-logo"><img class="nova-brand-icon" src="/icon.svg?v=5" alt=""><div>NOVA<small>SCHOOL LIFE PLATFORM</small></div></div><div class="auth-hero"><small>WELCOME TO NOVA</small><h1>学校生活を、<em>ひとつに。</em></h1><p>学校・学年・クラス・学習を、ひとつの上質な空間へ。</p></div><div class="tabs"><button id="regtab" class="on" onclick="authMode('reg')">初期登録</button><button id="logtab" onclick="authMode('login')">ログイン</button></div><div id="authform"></div></div></div>`;authMode('reg')}
function authMode(mode){$('#regtab')?.classList.toggle('on',mode==='reg');$('#logtab')?.classList.toggle('on',mode==='login');$('#authform').innerHTML=mode==='reg'?`<form class="stack" onsubmit="register(event)"><div class="school-autocomplete"><input id="schoolInput" class="input" name="schoolName" placeholder="学校名を入力（例：山村学園）" autocomplete="off" required oninput="schoolSuggest()" ><div id="schoolSuggestions"></div></div><select class="input" name="grade" required><option value="">学年を選択</option><option value="1">1年</option><option value="2">2年</option><option value="3">3年</option></select><select class="input" name="classPreset" id="classPreset" onchange="classMode(this.value)" required><option value="">組を選択</option><option value="1">1組</option><option value="2">2組</option><option value="3">3組</option><option value="4">4組</option><option value="5">5組</option><option value="6">6組</option><option value="7">7組</option><option value="8">8組</option><option value="9">9組</option><option value="10">10組</option><option value="11">11組</option><option value="12">12組</option><option value="13">13組</option><option value="14">14組</option><option value="15">15組</option><option value="16">16組</option><option value="17">17組</option><option value="18">18組</option><option value="19">19組</option><option value="20">20組</option><option value="custom">その他・英字</option></select><input id="customClass" class="input hidden" name="classNameCustom" placeholder="A / EL / 特進など"><input class="input" name="attendanceNo" type="number" min="1" step="1" placeholder="出席番号" required><div class="two"><input class="input" name="lastName" placeholder="姓" required><input class="input" name="firstName" placeholder="名" required></div><label class="photo-upload">プロフィール写真<input class="input" name="icon" type="file" accept="image/*" onchange="previewPhoto(event)"></label><input type="hidden" id="iconData" name="iconData"><input class="input" name="password" type="password" placeholder="パスワード（6文字以上）" required><input class="input" name="password2" type="password" placeholder="パスワード確認" required><label class='legal-consent'><input type='checkbox' name='legalConsent' required><span><a href='#' onclick="showLegalDocument('terms');return false">利用規約</a> と <a href='#' onclick="showLegalDocument('privacy');return false">プライバシーポリシー</a> を確認し、同意します</span></label><button class="btn">Novaを始める</button></form>`:`<form class="stack" onsubmit="login(event)"><div class="school-autocomplete"><input id="loginSchoolInput" class="input" name="schoolName" placeholder="学校名を入力（例：山村学園）" autocomplete="off" required oninput="loginSchoolSuggest()" ><div id="loginSchoolSuggestions"></div></div><div class="two"><input class="input" name="lastName" placeholder="姓" required><input class="input" name="firstName" placeholder="名" required></div><input class="input" name="password" type="password" placeholder="パスワード" required><button class="btn">ログイン</button></form>`}
let loginSchoolTimer;
async function loginSchoolSuggest(){
  clearTimeout(loginSchoolTimer);
  const input=$('#loginSchoolInput');
  const box=$('#loginSchoolSuggestions');
  const q=input.value.trim();
  if(!q){box.innerHTML='';return}
  loginSchoolTimer=setTimeout(async()=>{
    try{
      const a=await api('/api/schools?q='+encodeURIComponent(q));
      box.innerHTML=a.slice(0,8).map(x=>`<button type="button" class="school-option" data-school-name="${esc(x.name)}"><b>${esc(x.name)}</b>${x.location?`<small>${esc(x.location)}</small>`:''}</button>`).join('')||'<div class="school-noresult">候補が見つかりません</div>';
    }catch{box.innerHTML='<div class="school-noresult">学校候補を取得できません</div>'}
  },180);
}
function pickLoginSchool(name){
  const input=$('#loginSchoolInput');
  input.value=name;
  $('#loginSchoolSuggestions').innerHTML='';
  input.focus();
}

let schoolTimer;
async function schoolSuggest(){
  clearTimeout(schoolTimer);
  const input=$('#schoolInput');
  const box=$('#schoolSuggestions');
  const q=input.value.trim();
  input.dataset.schoolId='';
  if(!q){box.innerHTML='';return}
  schoolTimer=setTimeout(async()=>{
    try{
      const a=await api('/api/schools?q='+encodeURIComponent(q));
      box.innerHTML=a.slice(0,8).map(x=>`<button type="button" class="school-option" data-school-id="${esc(x.id)}" data-school-name="${esc(x.name)}"><b>${esc(x.name)}</b>${x.location?`<small>${esc(x.location)}</small>`:''}</button>`).join('')||'<div class="school-noresult">候補が見つかりません</div>';
    }catch{box.innerHTML='<div class="school-noresult">学校候補を取得できません</div>'}
  },180);
}
function pickSchool(id,name){
  const input=$('#schoolInput');
  input.value=name;
  input.dataset.schoolId=id;
  $('#schoolSuggestions').innerHTML='';
  input.focus();
}
function classMode(v){
  const el=$('#customClass');
  el.classList.toggle('hidden',v!=='custom');
  el.required=v==='custom';
  if(v!=='custom')el.value='';
}
function previewPhoto(e){
  const f=e.target.files?.[0];
  if(!f)return;
  if(!f.type.startsWith('image/'))return toast('画像ファイルを選択してください');
  if(f.size>4*1024*1024)return toast('写真は4MB以下にしてください');
  const r=new FileReader();
  r.onload=()=>$('#iconData').value=r.result;
  r.readAsDataURL(f);
}
async function register(e){
  e.preventDefault();
  const f=new FormData(e.target);
  const school=$('#schoolInput');
  if(!school.value.trim())return toast('学校名を入力してください');
  if(f.get('password')!==f.get('password2'))return toast('パスワードが一致しません');
  const className=f.get('classPreset')==='custom'?String(f.get('classNameCustom')||'').trim():f.get('classPreset');
  if(!className)return toast('クラスを選択または入力してください');
  const body={
    schoolId:school.dataset.schoolId||school.value.trim(),
    schoolName:school.value.trim(),
    grade:f.get('grade'),
    className,
    attendanceNo:String(f.get('attendanceNo')||'').trim(),
    lastName:String(f.get('lastName')||'').trim(),
    firstName:String(f.get('firstName')||'').trim(),
    icon:$('#iconData')?.value||'',
    password:f.get('password'),
    legalConsent:true,
    legalVersion:NOVA_LEGAL_VERSION
  };
  try{
    setSession(await api('/api/register',{method:'POST',body:JSON.stringify(body)}));
    view='home';
    await render(true);
    toast('登録が完了しました。所属クラスに参加しました');
  }catch(x){toast(x.message)}
}
async function login(e){
  e.preventDefault();
  const f=new FormData(e.target);
  const body={
    schoolName:String(f.get('schoolName')||'').trim(),
    lastName:String(f.get('lastName')||'').trim(),
    firstName:String(f.get('firstName')||'').trim(),
    password:String(f.get('password')||'')
  };
  if(!body.schoolName||!body.lastName||!body.firstName||!body.password)return toast('学校名・姓・名・パスワードを入力してください');
  try{
    setSession(await api('/api/login',{method:'POST',body:JSON.stringify(body)}));
    view='home';
    await render(true);
    toast('ログインしました');
  }catch(x){toast(x.message)}
}
async function go(v){view=v;if(v==='chat')chatPaneOpen=false;try{await render(true)}catch(e){console.error(e);toast(e.message||'画面を開けませんでした')}}
window.go=go
async function route(){const m=$("#main");if(view==='home')return home(m);if(view==='chat')return chat(m);if(view==='study')return study(m);if(view==='schedule')return scheduleView(m);if(view==='board')return board(m);if(view==='settings')return settings(m);return home(m)}
let chatPollTimer=null;
let friendRequestPollTimer=null;
let directInboxPollTimer=null;
let lastIncomingFriendRequestIds=new Set();
let lastIncomingMessageIds=new Set();
let homeSelectedDate=new Date();
let homeClockTimer=null;
function homeDay(delta){
  homeSelectedDate=new Date(homeSelectedDate.getFullYear(),homeSelectedDate.getMonth(),homeSelectedDate.getDate()+delta);
  home($("#main"));
}
function homeResetDay(){
  homeSelectedDate=new Date();
  home($("#main"));
}
function homeDayKey(d){
  return ['日','月','火','水','木','金','土'][d.getDay()];
}
function scheduleMatchesDay(item,d){
  const raw=String(item.day??'').trim();
  const key=homeDayKey(d);
  if(!raw)return false;
  if(raw===key||raw===key+'曜'||raw===key+'曜日')return true;
  if(/^\\d$/.test(raw)&&Number(raw)===d.getDay())return true;
  const map={'0':'日','1':'月','2':'火','3':'水','4':'木','5':'金','6':'土'};
  return map[raw]===key;
}
function homeFormatTaskDate(t){
  if(!t.dueAt)return '期限未設定';
  return new Date(t.dueAt).toLocaleDateString('ja-JP',{month:'numeric',day:'numeric'});
}
function homeNotificationItems(notes){
  return notes.filter(n=>!n.read);
}
async function home(m){
  const [tasks,notes,schedule,changes,friendRequests]=await Promise.all([api('/api/tasks').catch(()=>[]),api('/api/notifications').catch(()=>[]),api('/api/schedule').catch(()=>[]),api('/api/schedule/changes').catch(()=>[]),api('/api/friend-requests').catch(()=>({incoming:[],outgoing:[]}))]);
  const incomingFriendRequests=Array.isArray(friendRequests?.incoming)?friendRequests.incoming:[];
  const now=new Date();
  const selected=new Date(homeSelectedDate);
  const isToday=selected.toDateString()===now.toDateString();
  const dateText=selected.toLocaleDateString('ja-JP',{month:'long',day:'numeric'});
  const weekday=selected.toLocaleDateString('ja-JP',{weekday:'long'});
  const unfinished=tasks.filter(t=>!t.completed).slice(0,4);
  const unreadChats=homeNotificationItems(notes).filter(n=>['message','class_message','group_message','reply'].includes(n.type)).slice(0,4);
  const notices=homeNotificationItems(notes).filter(n=>!['message','class_message','group_message','reply'].includes(n.type)).slice(0,4);
  const dateKey=selected.getFullYear()+'-'+String(selected.getMonth()+1).padStart(2,'0')+'-'+String(selected.getDate()).padStart(2,'0');
  const daySchedule=[];
  for(const x of schedule){
    const ch=(changes||[]).find(c=>c.date===dateKey&&c.scheduleId===x.id);
    if(ch?.type==='cancel')continue;
    const item={...x};
    if(ch?.type==='subject')item.subject=ch.subject||item.subject;
    if(ch?.type==='period')item.period=ch.period||item.period;
    if(ch?.type==='room')item.room=ch.room||item.room;
    if(ch?.type==='temporary'){item.subject=ch.subject||item.subject;item.period=ch.period||item.period;item.room=ch.room||item.room;}
    if(scheduleMatchesDay(item,selected))daySchedule.push(item);
  }
  (changes||[]).filter(c=>c.date===dateKey&&c.type==='temporary'&&!c.scheduleId).forEach(c=>daySchedule.push({id:c.id,period:c.period||'',subject:c.subject||'臨時授業',room:c.room||'',day:homeDayKey(selected)}));
  daySchedule.sort((a,b)=>Number(a.period||0)-Number(b.period||0));
  const scheduleHtml=daySchedule.map(x=>`<div class="home-schedule-row"><span class="period">${esc(x.period)}限</span><div><b>${esc(x.subject||'授業')}</b><small>${esc(x.room||'')}</small></div></div>`).join('')||'<div class="home-empty">この日の時間割は未登録です</div>';
  const taskHtml=unfinished.map(t=>`<button class="home-task-row" onclick="window.go('schedule')"><span class="task-dot"></span><div><b>${esc(t.title||'課題')}</b><small>${esc(t.subject||'課題')} · ${homeFormatTaskDate(t)}</small></div><span>›</span></button>`).join('')||'<div class="home-empty">未完了の課題はありません</div>';
  const chatHtml=unreadChats.map(n=>`<button class="home-unread-row" onclick="openNotificationChat(${JSON.stringify(n)})"><span class="unread-dot"></span><div><b>${esc(n.title||'新しいメッセージ')}</b><small>${esc(n.body||'未読のメッセージがあります')}</small></div><span>›</span></button>`).join('')||'<div class="home-empty">未読のチャットはありません</div>';
  const noticeHtml=notices.map(n=>`<div class="home-notice-row"><span class="notice-mark">•</span><div><b>${esc(n.title||'お知らせ')}</b><small>${esc(n.body||'')}</small></div></div>`).join('')||'<div class="home-empty">新しいお知らせはありません</div>';
  m.innerHTML=`<div class="nova-home nova-home-compact">
    <section class="home-head glass">
      <div><div class="eyebrow">NOVA · SCHOOL LIFE</div><div class="home-date-line"><strong>${dateText}</strong><span>${weekday}</span></div><div id="homeClock" class="home-clock"></div></div>
      <div class="home-head-profile"><div class="avatar">${me.icon?'<img src="'+esc(me.icon)+'">':profileFallbackHtml()}</div><div><b>${esc(me.lastName||'')} ${esc(me.firstName||'')}</b><small>${esc(me.grade)}年 · ${esc(me.className)}組</small></div></div>
    </section>
    <section class="home-card glass home-schedule-card">
      <div class="compact-card-head">
        <div><span class="card-icon">◷</span><div><b>時間割</b><small>${isToday?'今日':'選択中の日付'} · ${weekday}</small></div></div>
        <div class="day-controls"><button onclick="homeDay(-1)" aria-label="前の日">‹</button><button class="today-btn" onclick="homeResetDay()">今日</button><button onclick="homeDay(1)" aria-label="次の日">›</button></div>
      </div>
      <div class="home-schedule-list">${scheduleHtml}</div>
    </section>
    <div class="home-two-col">
      <section class="home-card glass">
        <div class="compact-card-head"><div><span class="card-icon">□</span><div><b>終わってない課題</b><small>${unfinished.length}件</small></div></div><button class="mini-link" onclick="window.go('schedule')">一覧 ›</button></div>
        <div class="home-list">${taskHtml}</div>
      </section>
      <section class="home-card glass">
        <div class="compact-card-head"><div><span class="card-icon">◌</span><div><b>未読のチャット</b><small>${unreadChats.length}件</small></div></div><button class="mini-link" onclick="window.go('chat')">チャット ›</button></div>
        <div class="home-list">${chatHtml}</div>
      </section>
    </div>
    <section class="home-card glass home-friend-request-card">
      <div class="compact-card-head"><div><span class="card-icon">♙</span><div><b>フレンド申請</b><small>${incomingFriendRequests.length}件</small></div></div><button class="mini-link" onclick="window.go('chat')">トークで確認 ›</button></div>
      <div class="home-friend-request-list">${incomingFriendRequests.map(x=>'<div class="home-friend-request-row"><div class="home-friend-request-user">'+avatarHtml(x.user)+'<div><b>'+esc(x.user?.displayName||'メンバー')+'</b><small>フレンド申請が届いています</small></div></div><div class="home-friend-request-actions"><button onclick="acceptFriendRequest(\''+esc(x.id)+'\');event.stopPropagation()">承認</button><button class="reject" onclick="rejectFriendRequest(\''+esc(x.id)+'\');event.stopPropagation()">拒否</button></div></div>').join('')||'<div class="home-empty">新しいフレンド申請はありません</div>'}</div>
    </section>
    <section class="home-card glass home-notice-card">
      <div class="compact-card-head"><div><span class="card-icon">♧</span><div><b>お知らせ</b><small>${notices.length}件の未読</small></div></div><button class="mini-link" onclick="api('/api/notifications/read',{method:'POST'}).then(()=>home($("#main"))).catch(x=>toast(x.message))">すべて既読</button></div>
      <div class="home-notice-list">${noticeHtml}</div>
    </section>
  </div>`;
  if(homeClockTimer)clearInterval(homeClockTimer);
  const updateClock=()=>{const el=$('#homeClock');if(el)el.textContent=new Date().toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',second:'2-digit'});};
  updateClock();
  homeClockTimer=setInterval(updateClock,1000);
}
let chatRoom='class';
let chatTarget=null;
let chatPaneOpen=false;
function resetChatForCurrentUser(){chatRoom='class';chatTarget=null;chatPaneOpen=false;currentChat=null;friends=[];}
async function refreshOpenChat(){
  if(view!=='chat'||!$('#chatbox'))return;
  try{
    const room=chatRoom;
    let fresh;
    if(room==='friend'&&chatTarget)fresh=await chatHtml(chatTarget);
    else if(room==='class'||room==='classadmin'||room==='gradeadmin'||room.startsWith('group:'))fresh=await groupChatHtml(room);
    else return;
    const box=$('#chatbox');
    if(!box)return;
    // Polling must never remove a message that is already visible.
    // A send can finish locally before another request sees the newly persisted row.
    // Only append messages that are genuinely missing from the current DOM.
    const tmp=document.createElement('div');
    tmp.innerHTML=fresh;
    const currentIds=new Set(
      [...box.querySelectorAll('[data-message-id]')]
        .map(x=>String(x.dataset.messageId||''))
        .filter(Boolean)
    );
    const incoming=[...tmp.querySelectorAll('[data-message-id]')];
    let added=false;
    for(const row of incoming){
      const id=String(row.dataset.messageId||'');
      if(!id||currentIds.has(id))continue;
      box.insertAdjacentHTML('beforeend',row.outerHTML);
      currentIds.add(id);
      added=true;
    }
    if(added)scrollChatToBottom();
  }catch(e){console.warn('NOVA_CHAT_POLL_ERROR',e)}
}
async function pollFriendRequests(){
  try{
    const data=await api('/api/friend-requests');
    const incoming=Array.isArray(data?.incoming)?data.incoming:[];
    const ids=new Set(incoming.map(x=>String(x.id)));
    const fresh=incoming.filter(x=>!lastIncomingFriendRequestIds.has(String(x.id)));
    if(lastIncomingFriendRequestIds.size&&fresh.length){
      fresh.forEach(x=>toast((x.user?.displayName||'相手')+'からフレンド申請が届きました'));
      if(view==='chat')chat($("#main"));
    }
    lastIncomingFriendRequestIds=ids;
  }catch(e){}
}
function startGlobalFriendRequests(){
  if(window.novaGlobalFriendRequestTimer)clearInterval(window.novaGlobalFriendRequestTimer);
  pollFriendRequests();
  window.novaGlobalFriendRequestTimer=setInterval(()=>pollFriendRequests(),10000);
}
let novaGlobalInboxTimer=null;
function startGlobalChatInbox(){
  if(novaGlobalInboxTimer)clearInterval(novaGlobalInboxTimer);
  pollDirectInbox();
  novaGlobalInboxTimer=setInterval(()=>pollDirectInbox(),5000);
}
async function pollDirectInbox(){
  try{
    const data=await api('/api/chats/inbox');
    const messages=Array.isArray(data?.messages)?data.messages:[];
    const fresh=messages.filter(x=>String(x?.id||'')&&!lastIncomingMessageIds.has(String(x.id)));
    if(lastIncomingMessageIds.size){
      for(const msg of fresh){
        const otherId=String(msg.from||'');
        if(otherId)mergeChatMessages(directChatCacheRoom(otherId),[],msg);
        if(view==='chat'&&chatRoom==='friend'&&String(chatTarget)===otherId){
          const box=$('#chatbox');
          if(box&&!box.querySelector('[data-message-id="'+CSS.escape(String(msg.id))+'"]')){
            const empty=box.querySelector('.chat-empty-state');
            if(empty)box.innerHTML=messageBubble(msg);else box.insertAdjacentHTML('beforeend',messageBubble(msg));
            scrollChatToBottom();
          }
        }else if(msg.fromName){
          toast(msg.fromName+'から新しいメッセージが届きました');
        }
      }
    }
    messages.forEach(msg=>{if(msg?.id)lastIncomingMessageIds.add(String(msg.id))});
    if(lastIncomingMessageIds.size>500)lastIncomingMessageIds=new Set([...lastIncomingMessageIds].slice(-300));
  }catch(e){}
}
async function chat(m){
  if(chatPollTimer)clearInterval(chatPollTimer);
  if(friendRequestPollTimer)clearInterval(friendRequestPollTimer);
  if(directInboxPollTimer)clearInterval(directInboxPollTimer);
  chatPollTimer=setInterval(()=>refreshOpenChat(),5000);
  wsConnect();
  const rooms=[{id:'class',title:me.grade+'年'+me.className+'組',sub:'クラス全員',icon:'C'}];
  if(hasClientRole('CLASS_ADMIN')||hasClientRole('GRADE_ADMIN')||hasClientRole('SCHOOL_ADMIN')||hasClientRole('SUPER_ADMIN'))rooms.push({id:'classadmin',title:'CLASS ADMIN',sub:'管理者トーク',icon:'A'});
  if(hasClientRole('GRADE_ADMIN')||hasClientRole('SCHOOL_ADMIN')||hasClientRole('SUPER_ADMIN'))rooms.push({id:'gradeadmin',title:me.grade+'年 GRADE ADMIN',sub:'学年管理者',icon:'G'});
  if(!friends.length){try{friends=await api('/api/friends')}catch(e){friends=[];console.warn('friends load failed',e)}}
  let groups=[];try{groups=await api('/api/groups')}catch(e){groups=[];console.warn('groups load failed',e)}
  let friendRequests={incoming:[],outgoing:[]};try{friendRequests=await api('/api/friend-requests')}catch(e){friendRequests={incoming:[],outgoing:[]};console.warn('friend requests load failed',e)}
  // Never trust a room left by a previous browser account.
  if(chatRoom==='school')chatRoom='class';
  if(chatRoom==='class' && (!me?.schoolId || !me?.grade || !me?.className))chatRoom='class';
  if(!rooms.some(r=>r.id===chatRoom)&&!chatRoom.startsWith('group:')&&chatRoom!=='friend')chatRoom='class';
  const selectedFriend=chatRoom==='friend'&&chatTarget?friends.find(x=>x.id===chatTarget):null;
  const selectedGroup=chatRoom.startsWith('group:')?groups.find(x=>x.id===chatRoom.slice(6)):null;
  const room=rooms.find(r=>r.id===chatRoom);
  const mobileChatOpen=chatPaneOpen;
  const title=selectedFriend?.displayName||selectedGroup?.name||room?.title||'トーク';
  const sub=selectedFriend?'個人トーク':selectedGroup?(selectedGroup.memberIds.length+'人のグループ'):room?.sub||'';
  let boxHtml=''; try{boxHtml=chatRoom==='friend'&&chatTarget?await chatHtml(chatTarget):await groupChatHtml(chatRoom)}catch(e){boxHtml='<div class="chat-empty-state"><b>トークを読み込めませんでした</b><small>'+esc(e.message||'通信エラー')+'</small></div>'}
  const canCompose=!!(chatRoom==='friend'&&chatTarget)||rooms.some(r=>r.id===chatRoom)||!!selectedGroup;
  const roomButton=r=>'<button class="line-room '+(chatRoom===r.id?'on':'')+'" onclick="selectChatRoom(\''+r.id+'\')"><span class="line-avatar">'+r.icon+'</span><span class="line-room-copy"><b>'+esc(r.title)+'</b><small>'+esc(r.sub)+'</small></span></button>';
  const groupButton=g=>'<button class="line-room '+(chatRoom==='group:'+g.id?'on':'')+'" onclick="selectChatRoom(\'group:'+g.id+'\')"><span class="line-avatar">G</span><span class="line-room-copy"><b>'+esc(g.name)+'</b><small>'+g.memberIds.length+'人</small></span></button>';
  const friendButton=f=>'<button class="line-room '+(chatRoom==='friend'&&chatTarget===f.id?'on':'')+'" onclick="openChat(\''+f.id+'\')">'+avatarHtml(f)+'<span class="line-room-copy"><b>'+esc(f.displayName)+'</b><small>個人チャット</small></span></button>';
  const requestButton=x=>'<div class="line-friend-request"><div class="line-friend-request-user">'+avatarHtml(x.user)+'<span class="line-room-copy"><b>'+esc(x.user?.displayName||'メンバー')+'</b><small>フレンド申請</small></span></div><div class="line-friend-request-actions"><button onclick="acceptFriendRequest(\''+x.id+'\')">承認</button><button class="reject" onclick="rejectFriendRequest(\''+x.id+'\')">拒否</button></div></div>';
function scrollChatToBottom(){
  const box=$('#chatbox');
  if(!box)return;
  const move=()=>{box.scrollTop=box.scrollHeight};
  requestAnimationFrame(()=>{move();requestAnimationFrame(move)});
  box.querySelectorAll('img').forEach(img=>img.addEventListener('load',move,{once:true}));
}
  m.innerHTML='<div class="line-chat"><aside class="line-chat-list glass '+(mobileChatOpen?'mobile-hide':'')+'"><div class="line-list-head"><div><div class="eyebrow">NOVA</div><h2>トーク</h2></div><div class="line-head-actions"><button class="line-new friend-add-top" title="友達を追加" onclick="openFriendAdd()">友達追加</button><button class="line-new" title="グループ作成" onclick="createGroup()">＋</button></div></div><div class="line-search"><input class="input" placeholder="トーク・友達を検索" oninput="filterChatList(this.value)"></div><div id="lineRoomList"><div class="line-label">学校</div>'+rooms.filter(r=>r.id==='class').map(roomButton).join('')+'<div class="line-label">管理者</div>'+rooms.filter(r=>r.id!=='class').map(roomButton).join('')+'<div class="line-label">グループ</div>'+(groups.map(groupButton).join('')||'<div class="line-empty">グループはありません</div>')+'<div class="line-label">友達</div>'+(friends.map(friendButton).join('')||'<div class="line-empty">友達を追加するとここに表示されます</div>')+'<div class="line-label">フレンド申請'+(friendRequests.incoming.length?'<span class="line-request-count">'+friendRequests.incoming.length+'</span>':'')+'</div>'+(friendRequests.incoming.map(requestButton).join('')||'<div class="line-empty">フレンド申請はありません</div>')+'</div></aside><section class="line-chat-main glass '+(mobileChatOpen?'mobile-show':'')+'"><header class="line-header"><button class="line-back" onclick="closeMobileChat()">‹</button><div class="line-header-avatar">'+(selectedFriend?avatarHtml(selectedFriend):'<span class="line-avatar">'+(selectedGroup?'G':room?.icon||'C')+'</span>')+'</div><div class="line-header-name"><b>'+esc(title)+'</b><small>'+esc(sub)+'</small></div>'+'<div class="line-call">'+((chatRoom==='class'||chatRoom==='classadmin'||chatRoom==='gradeadmin')?'<button class="line-vote-btn" title="管理者選出" onclick="openElectionModal()">投票</button>':'')+((room||selectedGroup)?'<button class="line-call-btn" title="所属メンバー" onclick="showTalkMembers()">👥</button>':'')+((selectedFriend||selectedGroup||room)?'<button class="line-call-btn" title="音声通話" onclick="startCall(\'audio\')">☎</button><button class="line-call-btn video" title="ビデオ通話" onclick="startCall(\'video\')">▣</button>':'')+'</div>'+'</header><div id="chatbox" class="line-messages">'+boxHtml+'</div>'+(canCompose?'<form class="line-compose" onsubmit="sendCurrentChat(event)"><label class="line-attach">＋<input type="file" accept="image/*" hidden onchange="sendImageFile(event)"></label><input id="chatText" class="line-input" name="text" placeholder="メッセージ" autocomplete="off"><button class="line-send" type="submit">➤</button></form>':'<div class="line-readonly">このトークにはメッセージを送信できません。</div>')+'</section></div>';
  scrollChatToBottom();
}
async function showTalkMembers(){
  const room=chatRoom;
  if(!['class','classadmin','gradeadmin'].includes(room)&&!room.startsWith('group:'))return;
  try{
    const data=room.startsWith('group:')?await api('/api/groups/'+encodeURIComponent(room.slice(6))+'/members'):await api('/api/talks/'+encodeURIComponent(room)+'/members');
    const members=Array.isArray(data.members)?data.members:[];
    const title=room==='class'?'クラスメンバー':room==='classadmin'?'CLASS ADMIN メンバー':room==='gradeadmin'?'GRADE ADMIN メンバー':'グループメンバー';
    const canManageGroup=room.startsWith('group:')&&['SUPER_ADMIN','SCHOOL_ADMIN','GRADE_ADMIN','CLASS_ADMIN'].some(hasClientRole);
    const canManageClass=room==='class'&&hasClientRole('CLASS_ADMIN');
    const manageButton=canManageGroup?'<div class="row" style="margin-bottom:12px"><button class="btn alt" onclick="openGroupMemberManager('+JSON.stringify(room.slice(6))+')">メンバーを管理</button></div>':canManageClass?'<div class="row" style="margin-bottom:12px"><button class="btn alt" onclick="openClassMemberManager()">メンバーを管理</button></div>':'';
    const html='<div class="nova-members-modal" id="novaMembersModal"><div class="nova-members-bg" onclick="closeTalkMembers()"></div><div class="nova-members-card"><div class="nova-members-head"><div><div class="eyebrow">NOVA / TALK</div><h3>'+esc(title)+'</h3><small>'+members.length+'人</small></div><button type="button" class="nova-members-close" onclick="closeTalkMembers()">×</button></div>'+manageButton+'<div class="nova-members-list">'+members.map(u=>'<div class="nova-member-row">'+avatarHtml(u)+'<div><b>'+esc(u.displayName||'メンバー')+'</b><small>'+esc((u.grade?u.grade+'年':'')+(u.className?' '+u.className+'組':''))+'</small></div></div>').join('')+'</div></div></div>';
    document.body.insertAdjacentHTML('beforeend',html);
  }catch(e){toast(e.message||'メンバーを取得できません')}
}
function closeTalkMembers(){document.getElementById('novaMembersModal')?.remove()}
async function openClassMemberManager(){
  try{
    const data=await api('/api/talks/class/members');
    const members=Array.isArray(data.members)?data.members:[];
    const modal=document.createElement('div');modal.className='nova-members-modal';modal.id='classManagerModal';
    modal.innerHTML='<div class="nova-members-bg" onclick="document.getElementById(\'classManagerModal\')?.remove()"></div><div class="nova-members-card"><div class="nova-members-head"><div><div class="eyebrow">NOVA / CLASS ADMIN</div><h3>クラスメンバー管理</h3><small>参加・退会</small></div><button type="button" class="nova-members-close" onclick="document.getElementById(\'classManagerModal\')?.remove()">×</button></div><div class="friend-add-search"><input id="classMemberSearch" class="input" placeholder="クラスメンバーを検索" autocomplete="off"></div><div id="classMemberCandidates" class="nova-members-list"><div class="line-empty">名前を入力してください</div></div><div class="nova-members-list" id="classCurrentMembers">'+members.map(u=>'<div class="nova-member-row">'+avatarHtml(u)+'<div style="flex:1"><b>'+esc(u.displayName||'メンバー')+'</b><small>参加中</small></div>'+(String(u.id)===String(me.id)?'<span class="sub">自分</span>':'<button class="btn alt class-remove-btn" data-user-id="'+esc(String(u.id))+'">退会</button>')+'</div>').join('')+'</div></div>';
    document.body.append(modal);
    const current=new Set(members.map(u=>String(u.id)));
    const search=async()=>{
      const q=String($('#classMemberSearch')?.value||'').trim();
      if(!q){$('#classMemberCandidates').innerHTML='<div class="line-empty">名前を入力してください</div>';return}
      try{
        const us=await api('/api/users/search?q='+encodeURIComponent(q));
        const list=us.filter(u=>String(u.id)!==String(me.id)&&String(u.schoolId||'')===String(me.schoolId||'')&&String(u.grade||'')===String(me.grade||'')&&String(u.className||'')===String(me.className||'')&&!current.has(String(u.id)));
        $('#classMemberCandidates').innerHTML=list.map(u=>'<div class="nova-member-row">'+avatarHtml(u)+'<div style="flex:1"><b>'+esc(u.displayName||'メンバー')+'</b><small>現在はトークから退会中</small></div><button class="btn alt class-add-btn" data-user-id="'+esc(String(u.id))+'">参加させる</button></div>').join('')||'<div class="line-empty">追加できるクラスメンバーが見つかりません</div>';
      }catch(e){toast(e.message||'検索できません')}
    };
    $('#classMemberSearch')?.addEventListener('input',search);
    modal.addEventListener('click',async e=>{
      const add=e.target.closest('.class-add-btn');
      const rem=e.target.closest('.class-remove-btn');
      try{
        if(add){
          add.disabled=true;
          await api('/api/talks/class/members',{method:'POST',body:JSON.stringify({userId:add.dataset.userId})});
          toast('メンバーを参加させました');
          modal.remove();openClassMemberManager();
        }else if(rem){
          if(!confirm('このメンバーをクラストークから退会させますか？'))return;
          rem.disabled=true;
          await api('/api/talks/class/members/'+encodeURIComponent(rem.dataset.userId),{method:'DELETE'});
          toast('メンバーを退会させました');
          modal.remove();openClassMemberManager();
        }
      }catch(x){toast(x.message||'変更できません')}
    });
  }catch(e){toast(e.message||'メンバー管理を開けません')}
}
async function openGroupMemberManager(groupId){
  try{
    const data=await api('/api/groups/'+encodeURIComponent(groupId)+'/members');
    const members=Array.isArray(data.members)?data.members:[];
    const modal=document.createElement('div');modal.className='nova-members-modal';modal.id='groupManagerModal';
    modal.innerHTML='<div class="nova-members-bg" onclick="document.getElementById(\'groupManagerModal\')?.remove()"></div><div class="nova-members-card"><div class="nova-members-head"><div><div class="eyebrow">NOVA / GROUP ADMIN</div><h3>メンバー管理</h3><small>追加・退会</small></div><button type="button" class="nova-members-close" onclick="document.getElementById(\'groupManagerModal\')?.remove()">×</button></div><div class="friend-add-search"><input id="groupMemberSearch" class="input" placeholder="追加する人を検索" autocomplete="off"></div><div id="groupMemberCandidates" class="nova-members-list"><div class="line-empty">名前や学校名を入力してください</div></div><div class="nova-members-list" id="groupCurrentMembers">'+members.map(u=>'<div class="nova-member-row">'+avatarHtml(u)+'<div style="flex:1"><b>'+esc(u.displayName||'メンバー')+'</b><small>参加中</small></div>'+(String(u.id)===String(me.id)?'<span class="sub">自分</span>':'<button class="btn alt group-remove-btn" data-user-id="'+esc(String(u.id))+'">退会</button>')+'</div>').join('')+'</div></div>';
    document.body.append(modal);
    const current=new Set(members.map(u=>String(u.id)));
    const search=async()=>{const q=String($('#groupMemberSearch')?.value||'').trim();if(!q){$('#groupMemberCandidates').innerHTML='<div class="line-empty">名前や学校名を入力してください</div>';return}try{const us=await api('/api/users/search?q='+encodeURIComponent(q));const list=us.filter(u=>String(u.id)!==String(me.id)&&!current.has(String(u.id)));$('#groupMemberCandidates').innerHTML=list.map(u=>'<div class="nova-member-row">'+avatarHtml(u)+'<div style="flex:1"><b>'+esc(u.displayName||'メンバー')+'</b><small>'+esc((u.schoolName||'')+(u.grade?' · '+u.grade+'年':'')+(u.className?' '+u.className+'組':''))+'</small></div><button class="btn alt group-add-btn" data-user-id="'+esc(String(u.id))+'">追加</button></div>').join('')||'<div class="line-empty">追加できるユーザーが見つかりません</div>'}catch(e){toast(e.message||'検索できません')}};
    $('#groupMemberSearch')?.addEventListener('input',search);
    modal.addEventListener('click',async e=>{const add=e.target.closest('.group-add-btn');const rem=e.target.closest('.group-remove-btn');try{if(add){add.disabled=true;await api('/api/groups/'+encodeURIComponent(groupId)+'/members',{method:'POST',body:JSON.stringify({userId:add.dataset.userId})});toast('メンバーを追加しました');openGroupMemberManager(groupId);modal.remove()}else if(rem){if(!confirm('このメンバーをグループから退会させますか？'))return;rem.disabled=true;await api('/api/groups/'+encodeURIComponent(groupId)+'/members/'+encodeURIComponent(rem.dataset.userId),{method:'DELETE'});toast('メンバーを退会させました');openGroupMemberManager(groupId);modal.remove()}}catch(e){toast(e.message||'メンバー操作に失敗しました')}});
  }catch(e){toast(e.message||'メンバー管理を開けません')}
}
async function openFriendAdd(){
  const html='<div class="nova-members-modal" id="friendAddModal"><div class="nova-members-bg" onclick="closeFriendAdd()"></div><div class="nova-members-card"><div class="nova-members-head"><div><div class="eyebrow">NOVA / FRIENDS</div><h3>友達を追加</h3><small>名前・学校名・学年・クラスで検索</small></div><button type="button" class="nova-members-close" onclick="closeFriendAdd()">×</button></div><div class="friend-add-search"><input id="friendSearchInput" class="input" placeholder="名前や学校名を入力" autocomplete="off" oninput="searchFriendCandidates()"></div><div id="friendCandidates" class="nova-members-list"><div class="line-empty">検索すると候補が表示されます</div></div></div></div>';
  document.body.insertAdjacentHTML('beforeend',html);
  const modal=document.getElementById('friendAddModal');
  modal?.addEventListener('click',e=>{
    const btn=e.target.closest('.friend-add-btn[data-user-id]');
    if(!btn||btn.disabled)return;
    addFriendFromSearch(btn.dataset.userId);
  });
  $('#friendSearchInput')?.focus();
}
function closeFriendAdd(){document.getElementById('friendAddModal')?.remove()}
async function searchFriendCandidates(){
  const q=String($('#friendSearchInput')?.value||'').trim();
  if(!q){$('#friendCandidates').innerHTML='<div class="line-empty">検索すると候補が表示されます</div>';return}
  try{
    const [us,friendList,requests]=await Promise.all([
      api('/api/users/search?q='+encodeURIComponent(q)),
      api('/api/friends'),
      api('/api/friend-requests')
    ]);
    const friendsSet=new Set(friendList.map(x=>String(x.id)));
    const outgoingSet=new Set((requests.outgoing||[]).map(x=>String(x.user?.id||x.to)));
    const list=us.filter(u=>u.id!==me.id&&!friendsSet.has(String(u.id)));
    $('#friendCandidates').innerHTML=list.map(u=>{
      const pending=outgoingSet.has(String(u.id));
      const button=pending
        ? '<button type="button" class="friend-add-btn friend-add-sent" disabled>送信済み</button>'
        : '<button type="button" class="friend-add-btn" data-user-id="'+esc(String(u.id))+'">追加</button>';
      return '<div class="nova-member-row friend-candidate">'+avatarHtml(u)+'<div><b>'+esc(u.displayName||'メンバー')+'</b><small>'+esc((u.schoolName||'')+(u.grade?' · '+u.grade+'年':'')+(u.className?' '+u.className+'組':''))+'</small></div>'+button+'</div>';
    }).join('')||'<div class="line-empty">追加できるユーザーが見つかりません</div>';
  }catch(e){toast(e.message||'ユーザーを検索できません')}
}
async function addFriendFromSearch(id2){
  const targetId=String(id2);
  const btn=[...document.querySelectorAll('.friend-candidate .friend-add-btn')].find(b=>b.dataset.userId===targetId);
  if(btn){btn.disabled=true;btn.textContent='送信中…';btn.classList.add('friend-add-sent')}
  try{
    const r=await api('/api/friends/'+encodeURIComponent(targetId),{method:'POST'});
    if(r?.accepted){
      if(btn)btn.textContent='追加済み';
      toast('友達に追加しました');
      try{friends=await api('/api/friends')}catch{}
      await searchFriendCandidates();
      chat($("#main"));
      return;
    }
    if(btn){btn.textContent='送信済み';btn.disabled=true}
    toast('フレンド申請を送りました');
    try{friends=await api('/api/friends')}catch{}
  }catch(e){
    if(btn){btn.disabled=false;btn.textContent='追加';btn.classList.remove('friend-add-sent')}
    toast(e.message||'フレンド申請に失敗しました');
    console.error('NOVA_FRIEND_REQUEST_ERROR',e);
  }
}

async function acceptFriendRequest(id2){try{await api('/api/friend-requests/'+encodeURIComponent(id2)+'/accept',{method:'POST'});friends=await api('/api/friends');toast('友達に追加しました');chat($("#main"))}catch(e){toast(e.message||'申請を承認できません')}}
async function rejectFriendRequest(id2){try{await api('/api/friend-requests/'+encodeURIComponent(id2)+'/reject',{method:'POST'});toast('フレンド申請を拒否しました');chat($("#main"))}catch(e){toast(e.message||'申請を拒否できません')}}
function filterChatList(q){const s=String(q||'').trim().toLowerCase();document.querySelectorAll('#lineRoomList .line-room').forEach(b=>{b.style.display=!s||b.textContent.toLowerCase().includes(s)?'flex':'none'})}async function createGroup(){
  if(!friends.length)friends=await api('/api/friends');
  if(!friends.length)return toast('先に友達を追加してください');
  const name=prompt('グループ名を入力してください');
  if(!name?.trim())return;
  const choices=friends.map((f,i)=>(i+1)+': '+f.displayName).join('\n');
  const raw=prompt('参加させる友達の番号をカンマ区切りで入力してください。\n\n'+choices);
  if(!raw?.trim())return;
  const indexes=raw.split(',').map(x=>Number(x.trim())-1).filter(x=>Number.isInteger(x)&&x>=0&&x<friends.length);
  const ids=[...new Set(indexes.map(i=>friends[i].id))];
  if(!ids.length)return toast('友達を1人以上選択してください');
  try{const g=await api('/api/groups',{method:'POST',body:JSON.stringify({name:name.trim(),memberIds:ids})});chatRoom='group:'+g.id;chatTarget=null;await render(true);toast('グループを作成しました')}catch(x){toast(x.message)}
}
async function startElectionPrompt(room){
  let type='';
  if(room==='classadmin'){
    type='CLASS_ADMIN';
  }else if(room==='gradeadmin'){
    if(!(hasClientRole('GRADE_ADMIN')||hasClientRole('SCHOOL_ADMIN')||hasClientRole('SUPER_ADMIN'))){
      toast('学年管理者権限が必要です');
      return;
    }
    const choice=prompt('開始する選挙を入力してください：GRADE_ADMIN / SCHOOL_ADMIN','GRADE_ADMIN');
    if(choice===null)return;
    type=choice.trim().toUpperCase();
    if(!['GRADE_ADMIN','SCHOOL_ADMIN'].includes(type)){
      toast('選挙種別が不正です');
      return;
    }
  }else{
    return;
  }
  let candidates=[];
  try{
    candidates=await api('/api/elections/candidates?type='+encodeURIComponent(type));
  }catch(e){
    toast(e.message);
    return;
  }
  if(!candidates.length){
    toast('候補者がいません');
    return;
  }
  const lines=candidates.map((u,i)=>(i+1)+': '+u.displayName).join('\\n');
  const raw=prompt((type==='CLASS_ADMIN'?'CLASS ADMIN':type==='GRADE_ADMIN'?'GRADE ADMIN':'SCHOOL ADMIN')+'候補者の番号をカンマ区切りで入力してください。\\n\\n'+lines);
  if(!raw?.trim())return;
  const ids=[...new Set(raw.split(',').map(x=>Number(x.trim())-1).filter(i=>Number.isInteger(i)&&i>=0&&i<candidates.length).map(i=>candidates[i].id))];
  if(!ids.length){
    toast('候補者を1人以上選択してください');
    return;
  }
  try{
    await api('/api/elections',{method:'POST',body:JSON.stringify({type,candidateIds:ids})});
    toast('投票を開始しました');
    await render(true);
  }catch(e){
    toast(e.message);
  }
}
async function selectChatRoom(room){chatRoom=room;chatTarget=null;chatPaneOpen=true;await render(true)}
async function closeMobileChat(){chatPaneOpen=false;await render(true)}
async function groupChatHtml(room,fallbackMessage=null){
  let data;
  if(room==='class')data=await api('/api/talks/class');
  else if(room.startsWith('group:'))data=await api('/api/groups/'+encodeURIComponent(room.slice(6)));
  else data=await api('/api/talks/'+encodeURIComponent(room));
  const messages=mergeChatMessages(room,data?.messages,fallbackMessage);
  try{if(room==='friend'&&chatTarget)await api('/api/chats/'+encodeURIComponent(chatTarget)+'/read',{method:'POST'});else if(room==='class'||room==='classadmin'||room==='gradeadmin')await api('/api/talks/'+encodeURIComponent(room)+'/read',{method:'POST'});else if(room.startsWith('group:'))await api('/api/groups/'+encodeURIComponent(room.slice(6))+'/read',{method:'POST'})}catch{}
  return messages.map(x=>messageBubble(x)).join('')||'<div class="chat-empty-state"><span>○</span><b>まだメッセージはありません</b><small>最初のメッセージを送ってみましょう。</small></div>';
}
async function openElectionModal(){
  try{
    const elections=await api('/api/elections');
    const scoped=elections.filter(e=>{
      if(e.status!=='OPEN'||e.endsAt<=Date.now())return false;
      if(chatRoom==='class')return e.type==='CLASS_ADMIN';
      if(chatRoom==='classadmin')return e.type==='GRADE_ADMIN';
      if(chatRoom==='gradeadmin')return e.type==='SCHOOL_ADMIN';
      return false;
    });
    if(!scoped.length){toast('現在投票できる選挙はありません');return}
    const modal=document.createElement('div'); modal.className='nova-election-modal'; modal.id='novaElectionModal';
    const cards=scoped.map(e=>{
      const title=e.type==='CLASS_ADMIN'?'CLASS ADMIN選挙':e.type==='GRADE_ADMIN'?'GRADE ADMIN選挙':'SCHOOL ADMIN選挙';
      const meId=me?.id;
      const candidate=(e.candidates||[]).find(c=>String(c.userId)===String(meId));
      const canVote=!!e.eligible&&!e.voted;
      const rows=(e.candidates||[]).slice().sort((x,y)=>(y.votes||0)-(x.votes||0)).map(c=>{
        const self=String(c.userId)===String(meId);
        const button=canVote&&!self?'<button class="nova-election-vote" onclick="voteElectionFromModal('+JSON.stringify(e.id)+','+JSON.stringify(c.id)+')">投票</button>':(self?'<span class="nova-election-self">自分</span>':'');
        return '<div class="nova-election-candidate"><div><b>'+esc(c.name)+'</b><small>'+Number(c.votes||0)+'票</small></div>'+button+'</div>';
      }).join('');
      const nominate=e.eligible&&!candidate?'<button class="nova-election-nominate" onclick="nominateElection('+JSON.stringify(e.id)+')">自分が立候補する</button>':candidate?'<div class="nova-election-nominated">立候補済み</div>':'';
      const remain=Math.max(0,e.endsAt-Date.now()),days=Math.floor(remain/86400000),hours=Math.floor(remain%86400000/3600000),mins=Math.floor(remain%3600000/60000);
      return '<section class="nova-election-card"><div class="nova-election-card-head"><div><small>'+title+'</small><h3>管理者を選出</h3></div><span>残り '+days+'日 '+hours+'時間 '+mins+'分</span></div><div class="nova-election-list">'+rows+'</div>'+nominate+'<div class="nova-election-status">'+(e.voted?'投票済み':e.eligible?'投票できます':'投票資格がありません')+'</div></section>';
    }).join('');
    modal.innerHTML='<div class="nova-election-bg" onclick="closeElectionModal()"></div><div class="nova-election-dialog"><div class="nova-election-head"><div><small>NOVA / ELECTION</small><h2>管理者選出</h2><p>候補者ごとの得票数を確認して投票できます。</p></div><button onclick="closeElectionModal()">×</button></div>'+cards+'</div>';
    document.body.appendChild(modal);
  }catch(e){toast(e.message)}
}
function closeElectionModal(){document.getElementById('novaElectionModal')?.remove()}
async function voteElectionFromModal(electionId,candidateId){try{await api('/api/elections/'+electionId+'/vote',{method:'POST',body:JSON.stringify({candidateId})});toast('投票しました');closeElectionModal();await render(true);setTimeout(openElectionModal,50)}catch(e){toast(e.message)}}
async function nominateElection(electionId){try{await api('/api/elections/'+electionId+'/candidate',{method:'POST',body:'{}'});toast('立候補しました');closeElectionModal();await render(true);setTimeout(openElectionModal,50)}catch(e){toast(e.message)}}
async function openChat(id2){chatRoom='friend';chatTarget=id2;chatPaneOpen=true;await render(true)}
async function openNotificationChat(n){
  try{
    if(n?.chatType==='direct'&&n.fromId){chatRoom='friend';chatTarget=n.fromId;chatPaneOpen=true;await render(true);return}
    if(n?.chatType==='talk'&&n.room){chatRoom=n.room;chatTarget=null;chatPaneOpen=true;await render(true);return}
  }catch(e){console.warn('NOVA_NOTIFICATION_CHAT_ERROR',e)}
  chatRoom='class';chatTarget=null;chatPaneOpen=true;await render(true)
}
function messageBubble(x){
  const mine=String(x.from||'')===String(me.id||'');
  const readCount=Number(x.readCount||0);
  const readTotal=Number(x.readTotal||0);
  const icon=x.fromIcon||'';
  const avatar=icon?'<img class="chat-avatar" src="'+esc(icon)+'" alt="">':'<span class="chat-avatar-fallback" aria-hidden="true">●</span>';
  const reply='';
  const time='<span>'+new Date(x.createdAt).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})+'</span>';
  const who='<b>'+(mine?'あなた':esc(x.fromName||'メンバー'))+'</b>';
  const image=x.image?'<img class="chat-image" src="'+esc(x.image)+'" onclick="openImage('+JSON.stringify(x.image)+')">':'';
  const text=x.text?'<div class="bubble-text">'+esc(x.text)+'</div>':'';
  const readLabel=mine?'<span class="read-status">'+(readTotal>1?(readCount>0?esc(String(readCount)+'人が既読'):'未読'):(readCount>0?'既読':'未読'))+'</span>':'';
  const deleteButton=mine&&x.id?'<button class="message-cancel-btn" type="button" data-message-id="'+esc(String(x.id))+'">送信取り消し</button>':'';
  const bubble='<div class="bubble '+(mine?'mine':'')+'"><div class="message-meta">'+who+time+readLabel+'</div>'+reply+image+text+'<div class="message-actions">'+deleteButton+'</div></div>';
  return '<div class="bubble-row '+(mine?'mine':'')+'" data-message-id="'+esc(String(x.id||''))+'">'+(mine?bubble+avatar:avatar+bubble)+'</div>';
}
async function deleteChatMessage(id2){
  if(!confirm('このメッセージを完全に削除しますか？'))return;
  try{
    await api('/api/messages/'+encodeURIComponent(id2)+'/delete',{method:'POST'});
    try{
      const keys=[];
      for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith('novaChatCache:'))keys.push(k)}
      for(const k of keys){
        const arr=JSON.parse(localStorage.getItem(k)||'[]');
        if(Array.isArray(arr)){
          const next=arr.filter(x=>String(x?.id||'')!==String(id2));
          localStorage.setItem(k,JSON.stringify(next));
        }
      }
    }catch{}
    const box=$('#chatbox');
    if(box){
      const row=box.querySelector('[data-message-id="'+CSS.escape(String(id2))+'"]');
      if(row)row.remove();
    }
    toast('メッセージを削除しました');
  }catch(e){toast(e.message)}
}
document.addEventListener('click',e=>{const b=e.target.closest?.('.message-cancel-btn');if(!b)return;e.preventDefault();e.stopPropagation();deleteChatMessage(b.dataset.messageId)});
function replyMessage(raw){try{window.novaReply=JSON.parse(raw)}catch{window.novaReply=null}const p=$('#replyPreview');if(p){p.textContent=window.novaReply?'返信: '+window.novaReply.text:'';p.classList.toggle('hidden',!window.novaReply)}}
function sendImageFile(e){const f=e.target.files?.[0];e.target.value='';if(!f)return;if(!f.type.startsWith('image/'))return toast('画像を選択してください');if(f.size>4*1024*1024)return toast('画像は4MB以下です');const r=new FileReader();r.onload=()=>sendCurrentChat(null,{image:r.result});r.readAsDataURL(f)}
function wsConnect(){if(!me)return;const token=novaSessionToken();if(window.novaWs?.readyState===WebSocket.OPEN&&window.novaWsToken===token)return;if(window.novaWs){try{window.novaWs.close()}catch{}window.novaWs=null}try{const p=location.protocol==='https:'?'wss':'ws';window.novaWsToken=token;window.novaWs=new WebSocket(p+'://'+location.host+'/ws?token='+encodeURIComponent(token));window.novaWs.onmessage=e=>{try{const x=JSON.parse(e.data);if(x.type==='call_signal'){handleCallSignal(x);return}if(x.type==='account_banned'){try{window.novaWs?.close()}catch{};showBannedScreen(x.reason||'Novaの利用規約により、このアカウントは利用停止されています。');return}if(x.type==='friend_request'){toast((x.request?.fromName||'相手')+'からフレンド申請が届きました');if(view==='chat')chat($("#main"));return}if(x.type==='friend_accepted'){toast((x.user?.displayName||'相手')+'がフレンド申請を承認しました');friends=api('/api/friends').catch(()=>friends);if(view==='chat')chat($("#main"));return}const box=$('#chatbox');if(x.type==='message_deleted'){if(!box)return;const row=box.querySelector('[data-message-id="'+CSS.escape(String(x.messageId||''))+'"]');if(row)row.remove();try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith('novaChatCache:'))continue;const arr=JSON.parse(localStorage.getItem(k)||'[]');if(Array.isArray(arr))localStorage.setItem(k,JSON.stringify(arr.filter(m=>String(m?.id||'')!==String(x.messageId||''))))}}catch{}return}
if(!x.message||!['message','group_message','class_message'].includes(x.type))return;
const id=String(x.message.id||'');if(!id)return;
// WebSocketで受信した個人メッセージは、画面を離れていても必ず端末キャッシュへ保存する。
// 「返信が届いた直後に別画面へ移動」した場合でも、次に戻ったときに復元できるようにする。
const cacheRoom=x.type==='message'?directChatCacheRoom(String(x.message.from)===String(me.id)?x.message.to:x.message.from):(x.type==='class_message'?'class':(x.type==='group_message'?(x.message.room==='class'?'class':(x.message.talkId?'group:'+String(x.message.talkId):chatRoom)):chatRoom));
mergeChatMessages(cacheRoom,[],x.message);
if(view!=='chat')return;
if(!box)return;
if(box.querySelector('[data-message-id="'+CSS.escape(id)+'"]'))return;const empty=box.querySelector('.chat-empty-state');if(empty)box.innerHTML=messageBubble(x.message);else box.insertAdjacentHTML('beforeend',messageBubble(x.message));box.scrollTop=box.scrollHeight}catch{}};window.novaWs.onclose=()=>{window.novaWs=null;window.novaWsToken='';if(window.novaBanned)return;setTimeout(()=>me&&!window.novaBanned&&novaSessionToken()&&wsConnect(),2000)}}catch{}}function sendSignal(x){if(window.novaWs?.readyState===WebSocket.OPEN)window.novaWs.send(JSON.stringify(x))}
let novaPeers={},novaStream=null,novaTargets=[],novaMode=null,novaRoomKey=null,novaCallId=null,novaPendingIce={};
function callScope(){
  if(chatRoom==='friend')return {scope:'friend',ids:chatTarget?[chatTarget]:[]};
  if(chatRoom==='school'||chatRoom==='class'||chatRoom==='classadmin'||chatRoom==='gradeadmin')return {scope:chatRoom,ids:[]};
  if(chatRoom.startsWith('group:'))return {scope:'group',groupId:chatRoom.slice(6),ids:[]};
  return null;
}
async function getCallParticipants(){
  const c=callScope();if(!c)return [];
  if(c.scope==='friend')return friends.filter(x=>c.ids.includes(x.id));
  const q=new URLSearchParams({scope:c.scope});if(c.groupId)q.set('groupId',c.groupId);
  const r=await api('/api/call/participants?'+q.toString());return r.participants||[];
}
function peerKey(id){return String(id)}
function sendCallSignal(toUserId,payload){sendSignal({type:'call_signal',toUserId,...payload})}
function createCallPeer(userId,initiator){
  const key=peerKey(userId);if(novaPeers[key])return novaPeers[key];
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
  novaPeers[key]=pc;
  if(novaStream)novaStream.getTracks().forEach(t=>pc.addTrack(t,novaStream));
  pc.onicecandidate=e=>{if(e.candidate)sendCallSignal(userId,{action:'ice',callId:novaCallId,candidate:e.candidate})};
  pc.ontrack=e=>attachRemoteStream(userId,e.streams[0]);
  pc.onconnectionstatechange=()=>{if(['failed','closed','disconnected'].includes(pc.connectionState))removeRemoteStream(userId)};
  if(initiator)pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>sendCallSignal(userId,{action:'offer',callId:novaCallId,mode:novaMode,offer:pc.localDescription})).catch(()=>{});
  return pc;
}
function attachRemoteStream(userId,stream){
  const stage=$('#callStage');if(!stage||!stream)return;
  if(novaMode==='audio'){
    const a=document.getElementById('remoteAudio');
    if(a){a.srcObject=stream;a.autoplay=true;a.playsInline=true;a.play?.().catch(()=>{});}
    return;
  }
  let v=document.getElementById('remote_'+userId);
  if(!v){v=document.createElement('video');v.id='remote_'+userId;v.autoplay=true;v.playsInline=true;v.className='remote-peer-video';v.dataset.userId=userId;stage.appendChild(v)}
  v.srcObject=stream;v.play?.().catch(()=>{});
}
function removeRemoteStream(userId){document.getElementById('remote_'+userId)?.remove()}
async function startCall(mode){
  const c=callScope();if(!c)return toast('このトークでは通話できません');
  try{
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error('安全な接続（HTTPS）が必要です');
    const participants=await getCallParticipants();
    if(!participants.length)return toast('通話相手がオンラインではありません');
    if(c.scope!=='friend'&&participants.length>7)return toast('通話は同時に8人までです');
    novaMode=mode;novaRoomKey=chatRoom;novaCallId=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
    novaTargets=participants.map(x=>x.id);novaPendingIce={};
    novaStream=await navigator.mediaDevices.getUserMedia({audio:true,video:mode==='video'});
    showCall(mode,novaStream);
    for(const p of participants)createCallPeer(p.id,true);
  }catch(e){endCall(false);toast(e?.message||'通話を開始できませんでした')}
}
function showCall(mode,stream){
  let b=$('#callWindow');
  if(!b){b=document.createElement('div');b.id='callWindow';b.className='call-window glass';document.body.append(b)}
  b.innerHTML='<div class="call-head"><b>'+(mode==='video'?'ビデオ通話':'音声通話')+'</b><button onclick="endCall()">×</button></div><div id="callStage" class="call-stage">'+(mode==='video'?'<video id="localVideo" autoplay muted playsinline></video>':'<div class="call-avatar">☎</div>')+'<audio id="remoteAudio" autoplay></audio></div><div class="call-controls"><button class="call-end" onclick="endCall()">通話を終了</button></div>';
  if(mode==='video'&&stream&&$('#localVideo'))$('#localVideo').srcObject=stream;
}
function clearIncomingCallUi(){document.getElementById('incomingCallPrompt')?.remove()}
function showIncomingCallPrompt(x){
  const existing=document.getElementById('incomingCallPrompt');if(existing)existing.remove();
  const mode=x.mode==='video'?'video':'audio';
  const title=esc(x.fromName||'相手');
  const payload=JSON.stringify(x).replace(/\\/g,'\\\\').replace(/"/g,'&quot;');
  const b=document.createElement('div');b.id='incomingCallPrompt';b.className='call-incoming glass';
  b.innerHTML='<div class="call-head"><b>着信</b></div><div class="call-incoming-body"><div class="call-avatar">☎</div><strong>'+title+'からの'+(mode==='video'?'ビデオ':'音声')+'通話</strong><p>応答しますか？</p></div><div class="call-incoming-actions"><button class="btn alt" onclick="rejectIncomingCall('+payload+')">拒否</button><button class="btn primary-btn" onclick="answerIncomingCall('+payload+')">応答</button></div>';
  document.body.appendChild(b);
}
function rejectIncomingCall(raw){
  try{const x=typeof raw==='string'?JSON.parse(raw):raw;if(x?.fromUserId)sendCallSignal(x.fromUserId,{action:'reject',callId:x.callId})}catch{}
  clearIncomingCallUi();
}
async function answerIncomingCall(raw){
  clearIncomingCallUi();
  const x=typeof raw==='string'?JSON.parse(raw):raw;
  try{
    if(novaCallId&&novaCallId!==x.callId)return;
    novaCallId=x.callId;novaMode=x.mode==='video'?'video':'audio';novaRoomKey=chatRoom;novaTargets=[String(x.fromUserId)];novaPendingIce={};
    novaStream=await navigator.mediaDevices.getUserMedia({audio:true,video:novaMode==='video'});
    showCall(novaMode,novaStream);
    const pc=createCallPeer(String(x.fromUserId),false);
    await pc.setRemoteDescription(x.offer);
    const queued=novaPendingIce[peerKey(x.fromUserId)]||[];
    for(const candidate of queued)await pc.addIceCandidate(candidate).catch(()=>{});
    delete novaPendingIce[peerKey(x.fromUserId)];
    const answer=await pc.createAnswer();await pc.setLocalDescription(answer);
    sendCallSignal(x.fromUserId,{action:'answer',callId:x.callId,answer:pc.localDescription});
  }catch(e){endCall(false);sendCallSignal(x.fromUserId,{action:'reject',callId:x.callId});toast(e?.message||'通話に応答できませんでした')}
}
async function handleCallSignal(x){
  if(x.action==='offer'){
    if(novaCallId&&novaCallId!==x.callId)return;
    showIncomingCallPrompt(x);
  }else if(x.action==='answer'){
    if(x.callId!==novaCallId)return;
    const pc=novaPeers[peerKey(x.fromUserId)];if(pc)await pc.setRemoteDescription(x.answer);
  }else if(x.action==='ice'){
    if(x.callId!==novaCallId)return;
    const pc=novaPeers[peerKey(x.fromUserId)];
    if(pc){
      if(pc.remoteDescription)await pc.addIceCandidate(x.candidate).catch(()=>{});
      else(novaPendingIce[peerKey(x.fromUserId)]??=[]).push(x.candidate);
    }
  }else if(x.action==='reject'){
    if(x.callId===novaCallId){toast('相手が応答しませんでした');if(novaTargets.length<=1)endCall(false)}
  }else if(x.action==='hangup'){
    if(x.callId!==novaCallId)return;
    removeRemoteStream(x.fromUserId);
    delete novaPeers[peerKey(x.fromUserId)];
    if(Object.keys(novaPeers).length===0)endCall(false);
  }
}
function endCall(notify=true){
  if(notify&&novaTargets.length&&novaCallId)novaTargets.forEach(id=>sendCallSignal(id,{action:'hangup',callId:novaCallId}));
  Object.values(novaPeers).forEach(pc=>pc.close());
  novaPeers={};novaPendingIce={};novaStream?.getTracks().forEach(t=>t.stop());novaStream=null;novaTargets=[];novaCallId=null;novaMode=null;novaRoomKey=null;clearIncomingCallUi();$('#callWindow')?.remove()
}
async function sendCurrentChat(e,extra={}){
  if(e)e.preventDefault();
  const input=$('#chatText');
  const text=String(input?.value||((e?.target instanceof HTMLFormElement)?new FormData(e.target).get('text'):'')||'').trim();
  if(!text&&!extra.image&&!extra.sticker)return;
  const body={text,...extra};
  try{
    let sent;
    if(chatRoom==='friend'){
      if(!chatTarget)throw new Error('相手を選択してください');
      sent=await api('/api/chats/'+encodeURIComponent(chatTarget),{method:'POST',body:JSON.stringify(body)});
    }else if(chatRoom==='class'){
      sent=await api('/api/talks/class/messages',{method:'POST',body:JSON.stringify(body)});
    }else if(chatRoom.startsWith('group:')){
      sent=await api('/api/groups/'+encodeURIComponent(chatRoom.slice(6))+'/messages',{method:'POST',body:JSON.stringify(body)});
    }else{
      sent=await api('/api/talks/'+encodeURIComponent(chatRoom)+'/messages',{method:'POST',body:JSON.stringify(body)});
    }
    if(input)input.value='';
    window.novaReply=null;
    // 送信直後に履歴GETで画面全体を置き換えると、一時的に古い履歴が返った際に
    // 直前まで表示されていたメッセージが消えることがある。送信成功時は現在の画面へ
    // サーバーが返したメッセージだけをID単位で追加し、履歴の再描画は行わない。
    const box=$('#chatbox');
    if(sent?.id){
      const cacheRoom=chatRoom==='friend'&&chatTarget?directChatCacheRoom(chatTarget):chatRoom;
      mergeChatMessages(cacheRoom,[],sent);
      if(box&&!box.querySelector('[data-message-id="'+CSS.escape(String(sent.id))+'"]')){
        const empty=box.querySelector('.chat-empty-state');
        if(empty)box.innerHTML=messageBubble(sent); else box.insertAdjacentHTML('beforeend',messageBubble(sent));
        box.scrollTop=box.scrollHeight;
      }
      // 送信直後はサーバー側の書き込みキューが完了する前にGETすると、
      // 古い履歴で画面を上書きして送信したメッセージが消えることがある。
      // 送信レスポンスをそのまま画面とローカルキャッシュへ反映し、
      // 次回の履歴取得でサーバー側のメッセージが確認できた時に統合する。
    }
  }catch(x){
    console.error('NOVA_SEND_ERROR',x);
    toast('送信できません: '+(x?.message||'通信エラー')+(x?.status?' ['+x.status+']':''));
  }
}
function directChatCacheRoom(id2){
  const a=String(me?.id||'guest'),b=String(id2||'');
  return 'friend:'+([a,b].sort().join(':'));
}
function chatCacheKey(room){return 'novaChatCache:'+String(me?.id||'guest')+':'+String(room||'');}
function readChatCache(room){
  try{const x=JSON.parse(localStorage.getItem(chatCacheKey(room))||'[]');return Array.isArray(x)?x:[]}catch{return []}
}
function migrateLegacyDirectChatCache(id2){
  const canonical=directChatCacheRoom(id2);
  const current=readChatCache(canonical);
  if(current.length)return current;
  const legacy='friend:'+String(id2);
  const old=readChatCache(legacy);
  if(old.length)writeChatCache(canonical,old);
  return old;
}
function writeChatCache(room,messages){
  try{localStorage.setItem(chatCacheKey(room),JSON.stringify((messages||[]).filter(x=>x&&x.id).slice(-200)))}catch{}
}
function mergeChatMessages(room,serverMessages,fallbackMessage=null){
  // サーバーの最新データを正とし、古いlocalStorageキャッシュで氏名や既読状態を上書きしない。
  const cache=readChatCache(room);
  const map=new Map();
  for(const x of cache)if(x?.id)map.set(String(x.id),x);
  for(const x of (Array.isArray(serverMessages)?serverMessages:[]))if(x?.id){
    const key=String(x.id);
    map.set(key,{...(map.get(key)||{}),...x});
  }
  if(fallbackMessage?.id){
    const key=String(fallbackMessage.id);
    map.set(key,{...(map.get(key)||{}),...fallbackMessage});
  }
  const result=[...map.values()].sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
  writeChatCache(room,result);
  return result;
}
async function chatHtml(id2,fallbackMessage=null){
  const cacheRoom=directChatCacheRoom(id2);
  migrateLegacyDirectChatCache(id2);
  let messages=[];
  let serverOk=false;
  try{
    const data=await api('/api/chats/'+encodeURIComponent(id2));
    messages=Array.isArray(data)?data:(Array.isArray(data?.messages)?data.messages:[]);
    serverOk=true;
  }catch(e){console.warn('NOVA_DIRECT_HISTORY_ERROR',e)}
  if(serverOk){
    // 個人トークの履歴はサーバーを唯一の正本にする。
    if(fallbackMessage?.id&&!messages.some(x=>String(x?.id)===String(fallbackMessage.id)))messages.push(fallbackMessage);
    messages.sort((a,b)=>(Number(a?.createdAt)||0)-(Number(b?.createdAt)||0));
    writeChatCache(cacheRoom,messages);
  }else{
    // サーバーが一時的に取得できない時だけ端末キャッシュを利用する。
    messages=mergeChatMessages(cacheRoom,[],fallbackMessage);
  }
  try{await api('/api/chats/'+encodeURIComponent(id2)+'/read',{method:'POST'})}catch{}
  return messages.map(x=>messageBubble(x)).join('')||'<div class="chat-empty-state"><span>○</span><b>まだメッセージはありません</b><small>最初のメッセージを送ってみましょう。</small></div>';
}
async function school(m){
  const [cls,events,tasks,schedule,elections]=await Promise.all([api('/api/class'),api('/api/events'),api('/api/tasks'),api('/api/schedule'),api('/api/elections')]);
  const posts=await api('/api/posts?kind=class');
m.innerHTML=`<div class="tabs"><button class="on">クラストーク</button><button onclick="schoolGrade()">学年</button><button onclick="schoolSchool()">学校</button><button onclick="adminPanel()">管理</button></div>
<div class="grid">
<section class="glass card span8 class-talk-card">
  <div class="class-talk-head"><div><div class="h">${esc(cls.talk.name)}</div><div class="sub">${cls.members.length}人 · クラス全員のトーク</div></div></div>
  <div id="classChatBox" class="chat class-chat-box">${classChatHtml(cls.messages)}</div>
  <form class="row" onsubmit="sendClassMsg(event)"><input class="input" name="text" placeholder="クラスにメッセージを送る" autocomplete="off"><button class="btn">送信</button></form>
</section>
<section class="glass card span4"><div class="h">CLASS BOARD</div>${posts.map(p=>`<div class="item"><b>${esc(p.title)}</b><p>${esc(p.body)}</p><div class="sub">${new Date(p.createdAt).toLocaleString('ja-JP')}</div></div>`).join('')||'<p class="sub">投稿はありません</p>'}</section>
<section class="glass card span4"><div class="h">SCHEDULE</div>${schedule.slice(0,8).map(x=>`<div class="item"><b>${esc(x.day)} ${esc(x.period)}限</b><div>${esc(x.subject)}</div><div class="sub">${esc(x.room)}</div></div>`).join('')||'<p class="sub">時間割は未登録</p>'}</section>
<section class="glass card span12"><div class="h">ELECTIONS</div>${elections.map(e=>`<div class="item"><b>${esc(e.type)}</b> <span class="sub">${e.status}</span><div class="row">${e.candidates.map(c=>`<button class="btn alt" onclick="vote('${e.id}','${c.id}')">${esc(c.name)} (${c.votes})</button>`).join('')}</div></div>`).join('')||'<p class="sub">進行中の投票はありません</p>'}</section></div>`;
}
function classChatHtml(messages){
  return (messages||[]).map(x=>`<div class="bubble ${x.from===me.id?'mine':''}"><div class="sub">${x.from===me.id?'あなた':esc(x.fromName||'クラスメンバー')}</div>${esc(x.text)}<div class="sub">${new Date(x.createdAt).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})}</div></div>`).join('')||'<p class="sub">まだメッセージはありません。最初のメッセージを送ってみましょう。</p>';
}
async function sendClassMsg(e){
  e.preventDefault();
  const f=new FormData(e.target);
  const text=String(f.get('text')||'').trim();
  if(!text)return;
  try{await api('/api/class/messages',{method:'POST',body:JSON.stringify({text})});e.target.reset();school($("#main"));}catch(x){toast(x.message)}
}
async function schoolGrade(){view='school';const m=$("#main");const p=await api('/api/posts?kind=grade');m.innerHTML=`<div class="glass card"><div class="h">GRADE BOARD</div>${p.map(x=>`<div class="item"><b>${esc(x.title)}</b><p>${esc(x.body)}</p></div>`).join('')||'<p class="sub">投稿はありません</p>'}</div>`}async function schoolSchool(){const p=await api('/api/posts?kind=school');$("#main").innerHTML=`<div class="glass card"><div class="h">SCHOOL BOARD</div>${p.map(x=>`<div class="item"><b>${esc(x.title)}</b><p>${esc(x.body)}</p></div>`).join('')||'<p class="sub">投稿はありません</p>'}</div>`}
async function vote(e,c){try{await api('/api/elections/'+e+'/vote',{method:'POST',body:JSON.stringify({candidateId:c})});toast('投票しました');school($("#main"))}catch(x){toast(x.message)}}
async function adminPanel(){
  const admins=await api('/api/admins');
  const canSuper=hasClientRole('SUPER_ADMIN');
  const canSchool=hasClientRole('SCHOOL_ADMIN')||canSuper;
  const canManage=canSchool||hasClientRole('GRADE_ADMIN')||hasClientRole('CLASS_ADMIN');
  $("#main").innerHTML=`<div class="grid">
    <section class="glass card span12">
      <div class="h">ADMIN CONTROL</div>
      <p class="sub">現在の権限で実行できる管理機能です。</p>
      <div class="row">
        ${canManage?'<button class="btn alt" onclick="scheduleView(document.getElementById(&quot;main&quot;))">時間割・授業変更</button>':''}
        ${canManage?'<button class="btn alt" onclick="createTaskPrompt()">課題を追加</button>':''}
        ${canSchool?'<button class="btn alt" onclick="createEventPrompt()">学校行事を追加</button>':''}
        ${canSchool?'<button class="btn alt" onclick="settings(document.getElementById(&quot;main&quot;))">学校・生徒管理</button>':''}
        ${canSuper?'<button class="btn alt" onclick="go(\'superadmin\')">SUPER ADMIN画面</button>':''}
      </div>
    </section>
    <section class="glass card span6">
      <div class="h">ADMINISTRATORS</div>
      ${admins.map(a=>`<div class="item row"><div class="avatar">${a.icon?'<img class="avatar" src="'+esc(a.icon)+'">':profileFallbackHtml()}</div><div><b>${esc(a.displayName)}</b><div class="sub">${esc([a.role||'STUDENT',...(Array.isArray(a.adminRoles)?a.adminRoles:[])].filter((v,i,x)=>x.indexOf(v)===i).join(' / '))}</div></div></div>`).join('')||'<p class="sub">管理者はいません</p>'}
    </section>
    <section class="glass card span6">
      <div class="h">ELECTION START</div>
      <p class="sub">管理者選挙を開始できます。</p>
      ${hasClientRole('CLASS_ADMIN')||canSchool||hasClientRole('GRADE_ADMIN')?'<button class="btn alt" onclick="startElection(\'CLASS_ADMIN\')">CLASS_ADMIN選挙</button>':''}
      ${hasClientRole('GRADE_ADMIN')||canSchool?'<button class="btn alt" onclick="startElection(\'GRADE_ADMIN\')">GRADE_ADMIN選挙</button>':''}
      ${hasClientRole('GRADE_ADMIN')||canSuper?'<button class="btn alt" onclick="startElection(\'SCHOOL_ADMIN\')">SCHOOL_ADMIN選挙</button>':''}
    </section>
  </div>`;
}
async function startElection(type){const us=await api('/api/users/search?q=');const ids=us.slice(0,5).map(x=>x.id);try{await api('/api/elections',{method:'POST',body:JSON.stringify({type,candidateIds:ids})});toast('選挙を開始しました');school($("#main"))}catch(x){toast(x.message)}}
async function people(m){const f=await api('/api/friends');m.innerHTML=`<div class="glass card"><div class="row"><input id="uq" class="input" placeholder="友達を検索" oninput="searchUsers()"></div><div id="users" class="list">${f.map(x=>userRow(x,false)).join('')}</div></div>`}function userRow(u,friend=true){return `<div class="item row"><div class="avatar">${esc(u.icon)}</div><div style="flex:1"><b>${esc(u.displayName)}</b><div class="sub">${esc(u.schoolName)} / ${esc(u.grade)}年${esc(u.className)}</div></div>${friend?'':'<button class="btn alt" onclick="addFriend(\''+u.id+'\')">追加</button>'}</div>`}async function searchUsers(){const q=$('#uq').value;const us=await api('/api/users/search?q='+encodeURIComponent(q));$('#users').innerHTML=us.map(x=>userRow(x,false)).join('')||'<p class="sub">見つかりません</p>'}async function addFriend(id2){await api('/api/friends/'+id2,{method:'POST'});toast('友達に追加しました');people($("#main"))}
async function study(m){
  try{books=await api('/api/study/books')}catch(e){
    m.innerHTML='<section class="glass card"><h2>学習を読み込めませんでした</h2><p class="sub">単語帳データの取得に失敗しました。ページを再読み込みしてください。</p><button class="btn primary-btn" id="studyReload">再読み込み</button></section>';
    $('#studyReload')?.addEventListener('click',()=>go('study'));return;
  }
  window.NOVA_STUDY_BOOKS=books;
  const cards=books.map(b=>{
    const seen=studyGetSeen(b.id).length;
    let total=0,stats={answered:0,correct:0};
    try{stats={...stats,...JSON.parse(localStorage.getItem(studyStatsKey(b.id))||'{}')}}catch{}
    total=stats.answered?Math.round(stats.correct/stats.answered*100):0;
    return '<section class="study-book-card glass"><div class="study-book-top"><span class="study-book-mark">'+bookIconHtml()+'</span><div><b>'+esc(b.name)+'</b><small>単語帳を開いて学習</small></div></div><div class="study-progress-track"><span style="width:'+Math.min(100,Math.round(seen/Math.max(1,estimateBookSize(b.id))*100))+'%"></span></div><div class="study-book-meta"><span>'+seen+'語学習済み</span><span>正答率 '+total+'%</span></div><div class="study-book-actions"><button class="btn primary-btn study-open-btn" data-book-id="'+esc(b.id)+'">学習する</button><button class="btn alt study-search-btn" data-book-id="'+esc(b.id)+'">単語検索</button></div></section>'
  }).join('');
  m.innerHTML='<div class="study-page"><section class="study-hero glass"><div><div class="eyebrow">NOVA STUDY</div><h2>単語を、覚えるまで。</h2><p>範囲・順番・出題方向・問題形式を自分で設定。4択、入力、リスニング、書き取り、フラッシュカードに対応しています。</p></div><div class="study-hero-actions"><button class="btn alt" id="studyGlobalSearch">単語・意味を検索</button></div></section><div class="study-section-head"><div><div class="eyebrow">WORD BOOKS</div><h3>単語帳</h3></div><span class="sub">4冊収録</span></div><div class="study-book-grid">'+cards+'</div></div>';
  $('#studyGlobalSearch')?.addEventListener('click',()=>openStudySearch());
  m.querySelectorAll('.study-open-btn').forEach(b=>b.addEventListener('click',()=>{
    const x=books.find(v=>v.id===b.dataset.bookId);if(x)openStudySetup(x.id,x.name,x.path);
  }));
  m.querySelectorAll('.study-search-btn').forEach(b=>b.addEventListener('click',()=>{
    const x=books.find(v=>v.id===b.dataset.bookId);if(x)openStudySearch(x.id,x.name,x.path);
  }));
}
function estimateBookSize(id2){
  return id2==='target1200'?1500:id2==='target1900'?1900:id2==='tekkyoku'?2000:400;
}
async function loadStudyBook(id2,pth){
  let entries=window.NOVA_BOOKS?.[id2];
  if(entries)return entries;
  const meta=books.find(x=>x.id===id2);
  if(meta?.entries?.length){window.NOVA_BOOKS=window.NOVA_BOOKS||{};window.NOVA_BOOKS[id2]=meta.entries;return meta.entries;}
  const r=await fetch(pth,{cache:'no-store'});
  if(!r.ok)throw new Error('HTTP '+r.status+' / '+pth);
  const text=await r.text();
  entries=parseBook(id2,text);
  if(!entries.length)throw new Error('データを解析できませんでした');
  window.NOVA_BOOKS=window.NOVA_BOOKS||{};
  window.NOVA_BOOKS[id2]=entries;
  return entries;
}
async function openStudySearch(id2='',name='',pth=''){
  try{
    if(id2){
      const entries=await loadStudyBook(id2,pth);
      window.NOVA_STUDY_SEARCH_ID=id2;
      $("#main").innerHTML='<div class="study-search-page"><section class="glass card"><div class="study-setup-head"><div><div class="eyebrow">WORD SEARCH</div><h2>'+esc(name)+'</h2><p class="sub">単語・意味・番号から検索できます。</p></div><button class="btn alt" id="studySearchBack">戻る</button></div><input id="studySearchInput" class="input study-search-input" placeholder="例：abundant / 豊富 / 1192" autocomplete="off"><div id="studySearchResults"></div></section></div>';
      $('#studySearchBack')?.addEventListener('click',()=>go('study'));
      const input=$('#studySearchInput');input?.addEventListener('input',()=>renderStudySearchResults(entries,String(input.value||'').trim().toLowerCase()));
      renderStudySearchResults(entries,'');
    }else{
      books=await api('/api/study/books');window.NOVA_STUDY_BOOKS=books;
      $("#main").innerHTML='<div class="study-search-page"><section class="glass card"><div class="study-setup-head"><div><div class="eyebrow">WORD SEARCH</div><h2>単語・意味を検索</h2><p class="sub">単語帳を選択して検索してください。</p></div><button class="btn alt" id="studySearchBack">戻る</button></div><div class="study-search-books">'+books.map(b=>'<button class="study-search-book" data-book-id="'+esc(b.id)+'"><b>'+esc(b.name)+'</b><span>検索する ›</span></button>').join('')+'</div></section></div>';
      $('#studySearchBack')?.addEventListener('click',()=>go('study'));
      document.querySelectorAll('.study-search-book').forEach(btn=>btn.addEventListener('click',()=>{
        const x=books.find(v=>v.id===btn.dataset.bookId);if(x)openStudySearch(x.id,x.name,x.path);
      }));
    }
  }catch(e){toast('単語データを読み込めませんでした: '+(e.message||'不明なエラー'))}
}
function filterStudySearch(id2){
  const q=String($('#studySearchInput')?.value||'').trim().toLowerCase();
  renderStudySearchResults(window.NOVA_BOOKS?.[id2]||[],q);
}
function renderStudySearchResults(entries,q){
  const box=$('#studySearchResults');if(!box)return;
  const list=entries.filter(x=>!q||String(x.no).includes(q)||String(x.q).toLowerCase().includes(q)||String(x.a).toLowerCase().includes(q)).slice(0,80);
  window.NOVA_STUDY_SEARCH_RESULTS=list;
  box.innerHTML='<div class="study-search-count">'+(q?list.length+'件':'全'+entries.length+'語中、先頭80件を表示')+'</div>'+(list.length?'<div class="study-search-results">'+list.map((x,i)=>'<button class="study-search-result" data-word-index="'+i+'"><span class="study-search-no">'+esc(x.no)+'</span><div><b>'+esc(x.q)+'</b><small>'+esc(x.a)+'</small></div><span>›</span></button>').join('')+'</div>':'<div class="home-empty">該当する単語がありません。</div>');
  box.querySelectorAll('.study-search-result').forEach(btn=>btn.addEventListener('click',()=>{
    const x=window.NOVA_STUDY_SEARCH_RESULTS?.[Number(btn.dataset.wordIndex)];if(x)showStudyWord(x);
  }));
}
function showStudyWord(x){
  const modal=document.createElement('div');modal.className='nova-role-modal';
  modal.innerHTML='<div class="nova-role-modal-bg"></div><div class="nova-role-modal-card glass study-word-modal"><div class="eyebrow">WORD</div><h3>'+esc(x.q)+'</h3><div class="study-word-answer">'+esc(x.a)+'</div><div class="nova-role-actions"><button class="btn alt" id="studyWordClose">閉じる</button></div></div>';
  document.body.append(modal);modal.querySelector('.nova-role-modal-bg').onclick=()=>modal.remove();modal.querySelector('#studyWordClose').onclick=()=>modal.remove();
}
async function openStudySetup(id2,name,pth){
  try{
    const entries=await loadStudyBook(id2,pth);
    if(!entries.length)return toast('単語データが空です');
    const max=entries.length,seenCount=studyGetSeen(id2).length,wrongCount=studyGetWrong(id2).length;
    let totalStats={answered:0,correct:0};try{totalStats={...totalStats,...JSON.parse(localStorage.getItem(studyStatsKey(id2))||'{}')}}catch{}
    const totalAccuracy=totalStats.answered?Math.round(totalStats.correct/totalStats.answered*100):0;
    $("#main").innerHTML='<div class="study-setup"><section class="glass card"><div class="study-setup-head"><div><div class="eyebrow">STUDY SETTINGS</div><h2>'+esc(name)+'</h2><p class="sub">全'+max+'語から自由に設定できます。</p></div><button class="btn alt" onclick="go(&quot;study&quot;)">戻る</button></div><div class="study-book-stats"><div><b>'+seenCount+'</b><small>出題済み</small></div><div><b>'+wrongCount+'</b><small>間違い</small></div><div><b>'+totalAccuracy+'%</b><small>累計正答率</small></div></div><div class="study-form-grid"><label><span>範囲</span><div class="study-range-inputs"><input id="studyRangeFrom" class="input" type="number" min="1" max="'+max+'" value="1"><span>〜</span><input id="studyRangeTo" class="input" type="number" min="1" max="'+max+'" value="'+Math.min(50,max)+'"></div></label><label><span>問題数</span><input id="studyCount" class="input" type="number" min="1" max="'+max+'" value="20"></label><label><span>出題方向</span><select id="studyDirection" class="input"><option value="en-ja">英語 → 日本語</option><option value="ja-en">日本語 → 英語</option><option value="random">ランダム</option><option value="both">両方向</option></select></label><label><span>順番</span><select id="studyOrder" class="input"><option value="number">番号順</option><option value="random">ランダム</option><option value="wrong">間違えたものを優先</option><option value="unseen">未出題を優先</option></select></label><label><span>問題形式</span><select id="studyMode" class="input"><option value="choice">4択</option><option value="choice-hard">4択（紛らわしい選択肢）</option><option value="input">入力</option><option value="flash">フラッシュカード</option><option value="listening">リスニング</option><option value="dictation">書き取り</option></select></label><label class="study-check"><input id="studySpeak" type="checkbox" checked> 読み上げる</label></div><div class="study-range-help">数字の範囲を変えるだけで、学校の小テスト対策にも使えます。</div><button class="btn primary-btn study-start" onclick="startStudy('+esc(JSON.stringify(id2))+')">この設定で学習開始</button><button class="btn alt study-reset" onclick="resetStudyProgress('+esc(JSON.stringify(id2))+')">この単語帳の学習履歴をリセット</button></section></div>';
  }catch(e){toast('単語データを読み込めませんでした: '+(e.message||'不明なエラー'))}
}
function resetStudyProgress(id2){
  if(!confirm('この単語帳の学習履歴をリセットしますか？'))return;
  localStorage.removeItem(studyWrongKey(id2));localStorage.removeItem(studySeenKey(id2));localStorage.removeItem(studyStatsKey(id2));toast('学習履歴をリセットしました');
  const b=books.find(x=>x.id===id2);if(b)openStudySetup(b.id,b.name,b.path);
}
function parseStudyRanges(raw,max){
  const out=[];const text=String(raw||'').trim();if(!text)return out;
  const normalized=text.replace(/[〜～−–—]/g,'-').replace(/[，、]/g,',');
  for(const part of normalized.split(/[,\s]+/).map(x=>x.trim()).filter(Boolean)){
    const m=part.match(/^(\d+)\s*-\s*(\d+)$/);
    if(m){let a=Number(m[1]),b=Number(m[2]);if(a>b)[a,b]=[b,a];a=Math.max(1,a);b=Math.min(max,b);for(let n=a;n<=b;n++)out.push(n-1)}
    else if(/^\d+$/.test(part)){const n=Number(part);if(n>=1&&n<=max)out.push(n-1)}
  }
  return [...new Set(out)];
}
function parseBook(id2,t){
  const lines=String(t||'').replace(/^\uFEFF/,'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(id2==='irohani'){
    const out=[];
    for(let i=0;i<lines.length;i++){
      const head=lines[i];
      if(head.startsWith('【')||/^\d+/.test(head)||/^[①-⑳]/.test(head)||head.includes('ページ'))continue;
      const meanings=[];let found=false;
      for(let j=i+1;j<Math.min(i+12,lines.length);j++){
        const line=lines[j];
        if(line.startsWith('【KEY】')){found=true;break}
        if(line.startsWith('【'))break;
        if(/^[①-⑳]/.test(line))meanings.push(line.replace(/^[①-⑳]\s*/,'').trim());
        else if(meanings.length)meanings.push(line);
      }
      if(found&&meanings.length)out.push({no:out.length+1,q:head,a:meanings.join('；'),type:'jp'});
    }
    return out;
  }
  const out=[];
  for(const line of lines){
    if(/^(英単語|No\.?|\d+\/\d+)$/.test(line))continue;
    let m=line.match(/^(\d+)\s+(.+?)\s{2,}(.+)$/);
    if(!m)m=line.match(/^(\d+)\t(.+?)\t(.+)$/);
    if(!m)m=line.match(/^(\d+)\s+([^\s]+)\s+(.+)$/);
    if(m){const no=Number(m[1]);if(Number.isFinite(no))out.push({no,q:m[2].trim(),a:m[3].trim(),type:'en'})}
  }
  return out;
}
function studyShuffle(a){return [...a].sort(()=>Math.random()-.5)}
function studyWrongKey(id2){return 'novaStudyWrong_'+id2}
function studySeenKey(id2){return 'novaStudySeen_'+id2}
function studyStatsKey(id2){return 'novaStudyStats_'+id2}
function studyGetWrong(id2){try{return JSON.parse(localStorage.getItem(studyWrongKey(id2))||'[]')}catch{return[]}}
function studyGetSeen(id2){try{return JSON.parse(localStorage.getItem(studySeenKey(id2))||'[]')}catch{return[]}}
function studySaveWrong(id2,no){const a=studyGetWrong(id2);if(!a.includes(no))a.push(no);localStorage.setItem(studyWrongKey(id2),JSON.stringify(a))}
function studySaveSeen(id2,no){const a=studyGetSeen(id2);if(!a.includes(no))a.push(no);localStorage.setItem(studySeenKey(id2),JSON.stringify(a))}
function studySaveStat(id2,ok){let s={answered:0,correct:0};try{s={...s,...JSON.parse(localStorage.getItem(studyStatsKey(id2))||'{}')}}catch{}s.answered++;if(ok)s.correct++;localStorage.setItem(studyStatsKey(id2),JSON.stringify(s))}
function studySpeak(text,lang){if(!window.speechSynthesis)return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=lang||'en-US';u.rate=.9;window.speechSynthesis.speak(u)}
function startStudy(id2){
  const a=window.NOVA_BOOKS?.[id2]||[];const from=Math.max(1,Number($('#studyRangeFrom')?.value)||1);const to=Math.min(a.length,Number($('#studyRangeTo')?.value)||from);const range=parseStudyRanges(from+'-'+to,a.length);
  if(!range.length||from>to)return toast('範囲を正しく入力してください');
  const byNo=new Map(a.map(x=>[Number(x.no),x]));let pool=range.map(i=>byNo.get(i+1)).filter(Boolean);if(!pool.length)return toast('指定した範囲の単語が見つかりません');
  const order=$('#studyOrder').value,wrongSet=new Set(studyGetWrong(id2)),seenSet=new Set(studyGetSeen(id2));
  if(order==='random')pool=studyShuffle(pool);
  if(order==='wrong')pool=[...pool.filter(x=>wrongSet.has(x.no)),...pool.filter(x=>!wrongSet.has(x.no))];
  if(order==='unseen')pool=[...pool.filter(x=>!seenSet.has(x.no)),...pool.filter(x=>seenSet.has(x.no))];
  let count=Math.min(Math.max(1,Number($('#studyCount').value)||20),pool.length);pool=pool.slice(0,count);
  const direction=$('#studyDirection').value,mode=$('#studyMode').value,speak=$('#studySpeak').checked;
  if(mode==='flash')return runFlashStudy(id2,pool,direction,speak);
  window.studySession={id:id2,pool,i:0,correct:0,wrong:[],direction,mode,speak,currentPair:null,answered:false};runStudyQuestion();
}
function studyQuestionPair(x,direction,index=0){if(direction==='both')return index%2===0?{q:x.q,a:x.a,lang:'en-US'}:{q:x.a,a:x.q,lang:'ja-JP'};const dir=direction==='random'?(Math.random()<.5?'en-ja':'ja-en'):direction;return dir==='ja-en'?{q:x.a,a:x.q,lang:'ja-JP'}:{q:x.q,a:x.a,lang:'en-US'}}
function renderStudyFeedback(ok){
  const s=window.studySession;if(!s||!s.currentPair)return;const x=s.pool[s.i],p=s.currentPair;
  studySaveSeen(s.id,x.no);studySaveStat(s.id,ok);if(ok)s.correct++;else{studySaveWrong(s.id,x.no);s.wrong.push(x)}s.answered=true;
  $("#main").innerHTML='<section class="glass card study-question study-feedback"><div class="study-progress">'+(s.i+1)+' / '+s.pool.length+'</div><div class="study-question-type">'+(ok?'CORRECT':'INCORRECT')+'</div><div class="study-feedback-result '+(ok?'correct':'incorrect')+'">'+(ok?'正解！':'不正解')+'</div><div class="study-prompt study-feedback-prompt">'+esc(p.q)+'</div><div class="study-answer-label">正解</div><div class="study-correct-answer">'+esc(p.a)+'</div>'+(s.speak?'<button class="btn alt study-speak-answer" id="studySpeakAnswer">🔊 正解を読み上げる</button>':'')+'<button class="btn primary-btn study-next-btn" id="studyNextBtn">次の問題</button></section>';
  $('#studySpeakAnswer')?.addEventListener('click',()=>studySpeak(p.a,p.lang));
  $('#studyNextBtn')?.addEventListener('click',nextStudyQuestion);
}
function nextStudyQuestion(){const s=window.studySession;if(!s||!s.answered)return;s.i++;s.currentPair=null;s.answered=false;runStudyQuestion()}
function studyChoiceAnswer(value){const s=window.studySession;if(!s||s.answered||!s.currentPair)return;renderStudyFeedback(String(value)===String(s.currentPair.a))}
function runStudyQuestion(){
  const s=window.studySession;if(!s||s.i>=s.pool.length)return finishStudy();const x=s.pool[s.i],p=studyQuestionPair(x,s.direction,s.i);s.currentPair=p;s.answered=false;
  const others=s.pool.filter(y=>y!==x),sameType=others.filter(y=>y.type===x.type),source=(s.mode==='choice-hard'&&sameType.length>=3)?sameType:others;
  let distractors=studyShuffle(source.map(y=>studyQuestionPair(y,s.direction,s.i).a).filter(v=>String(v)!==String(p.a)));if(distractors.length<3)distractors=studyShuffle(others.map(y=>studyQuestionPair(y,s.direction,s.i).a).filter(v=>String(v)!==String(p.a)));
  const choices=studyShuffle([p.a,...distractors]).filter((v,i,a)=>a.findIndex(z=>String(z)===String(v))===i).slice(0,4);if(!choices.some(v=>String(v)===String(p.a))){choices.pop();choices.unshift(p.a)}
  if(s.mode==='choice'||s.mode==='choice-hard'){
    $("#main").innerHTML='<section class="glass card study-question"><div class="study-progress">'+(s.i+1)+' / '+s.pool.length+'</div><div class="study-question-type">'+(p.lang==='en-US'?'ENGLISH':'JAPANESE')+'</div><div class="study-prompt">'+esc(p.q)+'</div><div class="study-actions">'+(s.speak?'<button class="btn alt" onclick="studySpeak('+JSON.stringify(p.q)+','+JSON.stringify(p.lang)+')">🔊 読み上げ</button>':'')+'</div><div class="study-choices">'+choices.map(o=>'<button class="study-choice" onclick="studyChoiceAnswer(decodeURIComponent(\''+encodeURIComponent(String(o))+'\'))">'+esc(o)+'</button>').join('')+'</div></section>';
    if(s.speak)setTimeout(()=>studySpeak(p.q,p.lang),250);
  }else if(s.mode==='input'||s.mode==='dictation'){
    $("#main").innerHTML='<section class="glass card study-question"><div class="study-progress">'+(s.i+1)+' / '+s.pool.length+'</div><div class="study-question-type">'+(s.mode==='dictation'?'WRITE':'INPUT')+'</div><div class="study-prompt">'+esc(p.q)+'</div>'+(s.speak?'<button class="btn alt" onclick="studySpeak('+JSON.stringify(p.q)+','+JSON.stringify(p.lang)+')">🔊 読み上げ</button>':'')+'<input id="studyAnswer" class="input study-answer" autocomplete="off" placeholder="'+(p.lang==='en-US'?'英語を入力':'日本語を入力')+'" onkeydown="if(event.key===\'Enter\')answerStudyInput()"><button class="btn primary-btn" onclick="answerStudyInput()">答え合わせ</button></section>';
    if(s.speak&&s.mode==='dictation')setTimeout(()=>studySpeak(p.q,p.lang),250);
  }else if(s.mode==='listening'){
    $("#main").innerHTML='<section class="glass card study-question"><div class="study-progress">'+(s.i+1)+' / '+s.pool.length+'</div><button class="study-listen" onclick="studySpeak('+JSON.stringify(p.q)+','+JSON.stringify(p.lang)+')">▶ 音声を再生</button><div class="study-prompt listening-prompt">音声を聞いて答えを選択</div><div class="study-choices">'+choices.map(o=>'<button class="study-choice" onclick="studyChoiceAnswer('+JSON.stringify(o)+')">'+esc(o)+'</button>').join('')+'</div></section>';
    if(s.speak)setTimeout(()=>studySpeak(p.q,p.lang),250);
  }
}
function answerStudyInput(){const s=window.studySession;if(!s||s.answered)return;const p=s.currentPair;if(!p)return;const raw=String($('#studyAnswer')?.value||'').trim().toLowerCase(),target=String(p.a||'').trim().toLowerCase();const ok=raw===target||target.split(/[，,、；;]/)[0].trim().toLowerCase()===raw;renderStudyFeedback(ok)}
function runFlashStudy(id2,pool,direction,speak){window.flashStudy={id:id2,pool,i:0,direction,speak,show:false,currentPair:null};renderFlashStudy()}
function renderFlashStudy(){
  const s=window.flashStudy;if(!s||s.i>=s.pool.length)return finishStudyFlash();const x=s.pool[s.i],p=studyQuestionPair(x,s.direction,s.i);s.currentPair=p;
  $("#main").innerHTML='<section class="glass card study-question flash-study"><div class="study-progress">'+(s.i+1)+' / '+s.pool.length+'</div><div class="study-flash-card" onclick="flashStudyReveal()"><span>'+(s.show?'答え':'問題')+'</span><strong>'+esc(s.show?p.a:p.q)+'</strong><small>'+(s.show?'タップで次へ':'タップして答えを見る')+'</small></div>'+(s.speak?'<button class="btn alt" onclick="studySpeak('+JSON.stringify(s.show?p.a:p.q)+','+JSON.stringify(p.lang)+')">🔊 読み上げ</button>':'')+'</section>';
  if(s.speak&&!s.show)setTimeout(()=>studySpeak(p.q,p.lang),250);
}
function flashStudyReveal(){const s=window.flashStudy;if(!s)return;if(!s.show){s.show=true;studySaveSeen(s.id,s.pool[s.i].no);renderFlashStudy()}else{s.i++;s.show=false;renderFlashStudy()}}
function finishStudy(){const s=window.studySession;if(!s)return;const acc=Math.round(s.correct/s.pool.length*100);$("#main").innerHTML='<section class="glass card study-result"><div class="eyebrow">STUDY COMPLETE</div><h2>学習終了</h2><div class="study-score"><strong>'+s.correct+'</strong><span>/ '+s.pool.length+'</span></div><p>正答率 '+acc+'%</p><div class="study-result-actions"><button class="btn primary-btn" onclick="go(&quot;study&quot;)">もう一度設定</button><button class="btn alt" onclick="startRetryStudy()">間違えたものをもう一度</button></div><div class="list">'+s.wrong.map(x=>'<div class="item"><b>'+esc(x.q)+'</b><div class="sub">'+esc(x.a)+'</div></div>').join('')||'<div class="home-empty">今回の間違いはありません。</div>'+'</div></section>'}
function startRetryStudy(){const s=window.studySession;if(!s?.wrong.length)return toast('間違えた問題はありません');s.pool=[...s.wrong];s.i=0;s.correct=0;s.wrong=[];s.currentPair=null;s.answered=false;runStudyQuestion()}
function finishStudyFlash(){const s=window.flashStudy;$("#main").innerHTML='<section class="glass card study-result"><div class="eyebrow">FLASHCARD COMPLETE</div><h2>フラッシュカード終了</h2><p>'+s.pool.length+'語を確認しました。</p><button class="btn primary-btn" onclick="go("study")">もう一度設定</button></section>'}
async function scheduleView(m){
  const canManage=hasClientRole('SUPER_ADMIN')||hasClientRole('SCHOOL_ADMIN')||hasClientRole('GRADE_ADMIN')||hasClientRole('CLASS_ADMIN');
  const canSchool=hasClientRole('SUPER_ADMIN')||hasClientRole('SCHOOL_ADMIN');
  try{
    const [schedule,events,tasks,changes]=await Promise.all([api('/api/schedule'),api('/api/events'),api('/api/tasks'),api('/api/schedule/changes')]);
    const days=['月','火','水','木','金','土','日'];
    const scheduleHtml=days.map(d=>{const items=schedule.filter(x=>String(x.day).replace('曜日','')===d).sort((a,b)=>Number(a.period||0)-Number(b.period||0));return '<div class="schedule-day"><b>'+d+'曜日</b>'+(items.length?items.map(x=>'<div class="schedule-item"><span>'+esc(x.period)+'限</span><strong>'+esc(x.subject||'授業')+'</strong><small>'+esc(x.room||'')+'</small>'+(canManage?'<div class="schedule-actions"><button onclick="editSchedule('+JSON.stringify(x)+')">編集</button><button onclick="deleteSchedule('+JSON.stringify(x.id)+')">削除</button></div>':'')+'</div>').join(''):'<div class="home-empty">未登録</div>')+'</div>'}).join('');
    const eventHtml=events.map(e=>'<div class="item"><b>'+esc(e.title)+'</b><div class="sub">'+esc(e.date||'')+(e.place?' · '+esc(e.place):'')+'</div><p>'+esc(e.body||'')+'</p>'+(canSchool?'<button class="ban-btn" onclick="editEvent('+JSON.stringify(e)+')">編集</button> <button class="ban-btn" onclick="deleteEvent('+JSON.stringify(e.id)+')">削除</button>':'')+'</div>').join('')||'<div class="home-empty">予定はありません</div>';
    const taskHtml=tasks.map(t=>'<div class="item"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" '+(t.completed?'checked':'')+' onchange="toggleTask('+JSON.stringify(t.id)+')"><div><b>'+esc(t.title||'課題')+'</b><div class="sub">'+esc(t.subject||'')+' · '+homeFormatTaskDate(t)+'</div></div></label>'+(canManage?'<div style="margin-top:8px"><button class="ban-btn" onclick="editTask('+JSON.stringify(t)+')">編集</button> <button class="ban-btn" onclick="deleteTask('+JSON.stringify(t.id)+')">削除</button></div>':'')+'</div>').join('')||'<div class="home-empty">課題はありません</div>';
    const changeHtml=(changes||[]).sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(x=>'<div class="item"><b>'+esc(x.date)+' · '+({cancel:'休講',subject:'科目変更',period:'時限変更',room:'教室変更',temporary:'臨時授業'}[x.type]||'授業変更')+'</b><div class="sub">'+esc(x.subject||'')+(x.period?' · '+esc(x.period)+'限':'')+(x.room?' · '+esc(x.room):'')+'</div><p>'+esc(x.note||'')+'</p>'+(canManage?'<button class="ban-btn" onclick="deleteScheduleChange('+JSON.stringify(x.id)+')">取消</button>':'')+'</div>').join('')||'<div class="home-empty">授業変更はありません</div>';
    m.innerHTML='<div class="schedule-page"><section class="glass card"><div class="eyebrow">NOVA SCHEDULE</div><h2>予定・時間割</h2><p class="sub">時間割・学校行事・課題をまとめて確認できます。</p><div class="schedule-week">'+scheduleHtml+'</div></section>'+(canManage?'<section class="glass card schedule-editor"><div class="eyebrow">TEMPORARY CHANGE</div><h3>授業変更</h3><form onsubmit="addScheduleChange(event)" class="schedule-add-form"><input class="input" name="date" type="date" required><select class="input" name="type"><option value="cancel">休講</option><option value="subject">科目変更</option><option value="period">時限変更</option><option value="room">教室変更</option><option value="temporary">臨時授業</option></select><select class="input" name="scheduleId"><option value="">対象の通常授業（臨時授業は空欄）</option>'+schedule.map(x=>'<option value="'+x.id+'">'+esc(x.day)+' '+esc(x.period)+'限 '+esc(x.subject)+'</option>').join('')+'</select><input class="input" name="subject" placeholder="変更後の科目"><input class="input" name="period" placeholder="変更後の時限"><input class="input" name="room" placeholder="変更後の教室"><input class="input" name="note" placeholder="メモ"><button class="btn primary-btn">変更を登録</button></form></section>':'')+'<section class="glass card"><div class="compact-card-head"><b>授業変更一覧</b></div><div class="list">'+changeHtml+'</div></section></div><div class="home-two-col"><section class="glass card"><div class="compact-card-head"><div><b>学校行事</b></div>'+(canSchool?'<button class="mini-link" onclick="createEventPrompt()">＋追加</button>':'')+'</div><div class="list">'+eventHtml+'</div></section><section class="glass card"><div class="compact-card-head"><div><b>課題</b></div>'+(canManage?'<button class="mini-link" onclick="createTaskPrompt()">＋追加</button>':'')+'</div><div class="list">'+taskHtml+'</div></section></div>'+(canManage?'<section class="glass card schedule-editor"><div class="eyebrow">MANAGEMENT</div><h3>時間割を追加</h3><form class="schedule-add-form" onsubmit="addSchedule(event)"><select class="input" name="day"><option>月</option><option>火</option><option>水</option><option>木</option><option>金</option><option>土</option><option>日</option></select><input class="input" name="period" type="number" min="1" max="10" placeholder="限" required><input class="input" name="subject" placeholder="科目" required><input class="input" name="room" placeholder="教室（任意）"><input class="input" name="note" placeholder="メモ（任意）"><button class="btn primary-btn">追加</button></form></section>':'')+'</div>';
  }catch(e){m.innerHTML='<div class="glass card"><h2>予定を読み込めませんでした</h2><p class="sub">'+esc(e.message)+'</p></div>'}
}
async function addScheduleChange(e){e.preventDefault();const f=new FormData(e.target);try{await api('/api/schedule/changes',{method:'POST',body:JSON.stringify({date:f.get('date'),type:f.get('type'),scheduleId:f.get('scheduleId')||null,subject:f.get('subject')||'',period:f.get('period')||'',room:f.get('room')||'',note:f.get('note')||''})});toast('授業変更を登録しました');scheduleView($("#main"))}catch(x){toast(x.message)}}
async function deleteScheduleChange(id2){if(!confirm('この授業変更を取り消しますか？'))return;try{await api('/api/schedule/changes/'+id2,{method:'DELETE'});scheduleView($("#main"))}catch(x){toast(x.message)}}
async function addSchedule(e){e.preventDefault();const f=new FormData(e.target);try{await api('/api/schedule',{method:'POST',body:JSON.stringify({day:f.get('day'),period:f.get('period'),subject:f.get('subject'),room:f.get('room')||'',note:f.get('note')||''})});toast('時間割を追加しました');scheduleView($("#main"))}catch(x){toast(x.message)}}
async function editSchedule(x){const subject=prompt('科目',x.subject||'');if(subject===null)return;const room=prompt('教室',x.room||'');if(room===null)return;const day=prompt('曜日（例：月）',x.day||'月');if(day===null)return;const period=prompt('時限',x.period||'1');if(period===null)return;try{await api('/api/schedule/'+x.id,{method:'PATCH',body:JSON.stringify({day,period,subject,room})});scheduleView($("#main"))}catch(e){toast(e.message)}}
async function deleteSchedule(id2){if(!confirm('この時間割を削除しますか？'))return;try{await api('/api/schedule/'+id2,{method:'DELETE'});scheduleView($("#main"))}catch(e){toast(e.message)}}
async function createEventPrompt(){const title=prompt('行事名');if(!title?.trim())return;const date=prompt('日付（YYYY-MM-DD）');if(!date?.trim())return;const place=prompt('場所（任意）')||'';const body=prompt('内容（任意）')||'';try{await api('/api/events',{method:'POST',body:JSON.stringify({title,date,place,body})});toast('行事を追加しました');scheduleView($("#main"))}catch(e){toast(e.message)}}
async function editEvent(e){const title=prompt('行事名',e.title||'');if(title===null)return;const date=prompt('日付',e.date||'');if(date===null)return;const place=prompt('場所',e.place||'');if(place===null)return;const body=prompt('内容',e.body||'');if(body===null)return;try{await api('/api/events/'+e.id,{method:'PATCH',body:JSON.stringify({title,date,place,body})});scheduleView($("#main"))}catch(x){toast(x.message)}}
async function deleteEvent(id2){if(!confirm('この行事を削除しますか？'))return;try{await api('/api/events/'+id2,{method:'DELETE'});scheduleView($("#main"))}catch(e){toast(e.message)}}
async function createTaskPrompt(){const title=prompt('課題名');if(!title?.trim())return;const subject=prompt('教科（任意）')||'';const dueAt=prompt('期限（YYYY-MM-DD、任意）')||'';const detail=prompt('内容（任意）')||'';try{await api('/api/tasks',{method:'POST',body:JSON.stringify({title,subject,dueAt:dueAt?new Date(dueAt).getTime():null,detail})});toast('課題を追加しました');scheduleView($("#main"))}catch(e){toast(e.message)}}
async function editTask(t){const title=prompt('課題名',t.title||'');if(title===null)return;const subject=prompt('教科',t.subject||'');if(subject===null)return;const due=prompt('期限（YYYY-MM-DD、空欄で解除）',t.dueAt?new Date(t.dueAt).toISOString().slice(0,10):'');if(due===null)return;try{await api('/api/tasks/'+t.id,{method:'PATCH',body:JSON.stringify({title,subject,dueAt:due?new Date(due).getTime():null})});scheduleView($("#main"))}catch(e){toast(e.message)}}
async function deleteTask(id2){if(!confirm('この課題を削除しますか？'))return;try{await api('/api/tasks/'+id2,{method:'DELETE'});scheduleView($("#main"))}catch(e){toast(e.message)}}
async function toggleTask(id2){try{await api('/api/tasks/'+id2+'/complete',{method:'POST'});scheduleView($("#main"))}catch(e){toast(e.message)}}
async function enableNovaPush(){
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))return toast('この端末・ブラウザはプッシュ通知に対応していません');
  try{
    const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    if(permission!=='granted')return toast('通知の許可が必要です');
    const reg=await navigator.serviceWorker.ready;
    const keyRes=await api('/api/push/vapid-public-key');
    const raw=String(keyRes.publicKey||'').replace(/-/g,'+').replace(/_/g,'/');
    const bin=atob(raw+'='.repeat((4-raw.length%4)%4));
    const key=Uint8Array.from(bin,c=>c.charCodeAt(0));
    let sub=await reg.pushManager.getSubscription();
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    await api('/api/push/subscribe',{method:'POST',body:JSON.stringify({subscription:sub.toJSON()})});
    toast('プッシュ通知を有効にしました');settings($("#main"));
  }catch(e){console.error('NOVA_PUSH_ERROR',e);toast(e?.message||'プッシュ通知を有効にできませんでした')}
}
async function disableNovaPush(){
  try{const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();if(sub){await api('/api/push/unsubscribe',{method:'POST',body:JSON.stringify({endpoint:sub.endpoint})});await sub.unsubscribe()}toast('プッシュ通知を停止しました');settings($("#main"))}catch(e){toast(e?.message||'通知の停止に失敗しました')}
}
async function testNovaPush(){
  try{await api('/api/push/test',{method:'POST',body:'{}'});toast('テスト通知を送信しました')}catch(e){toast(e?.message||'テスト通知を送信できませんでした')}
}
async function board(m){
  let active='grade';
  const renderBoard=async(kind)=>{
    active=kind;
    try{
      const posts=await api('/api/posts?kind='+encodeURIComponent(kind));
      const canPost=hasClientRole('SUPER_ADMIN')||hasClientRole('SCHOOL_ADMIN')||(kind==='grade'&&hasClientRole('GRADE_ADMIN'))||(kind==='class'&&hasClientRole('CLASS_ADMIN'));
      const title=kind==='grade'?'学年掲示板':'学校掲示板';
      const scopeText=kind==='grade'?String(me.grade||'')+'年の生徒・管理者が利用する掲示板':'学校全体の掲示板';
      m.innerHTML=`<div class="board-page">
        <div class="board-header"><div><div class="eyebrow">NOVA / BOARD</div><h1>掲示板</h1><p>${esc(scopeText)}</p></div></div>
        <div class="board-tabs">
          <button class="${kind==='grade'?'on':''}" onclick="boardSwitch('grade')">学年</button>
          <button class="${kind==='school'?'on':''}" onclick="boardSwitch('school')">学校</button>
        </div>
        ${canPost?`<section class="glass card board-compose"><div class="settings-card-title"><b>${esc(title)}へ投稿</b><span>管理者のみ投稿できます</span></div><input id="boardTitle" class="input" placeholder="タイトル"><textarea id="boardBody" class="input" rows="4" placeholder="内容を入力"></textarea><div class="settings-actions"><button class="btn primary-btn" onclick="createBoardPost('${kind}')">投稿する</button></div></section>`:''}
        <section class="glass card board-list"><div class="settings-card-title"><b>${esc(title)}</b><span>${posts.length}件</span></div>
          ${posts.map(p=>`<article class="board-post"><div class="board-post-head"><b>${esc(p.title||'無題')}</b><small>${new Date(p.createdAt).toLocaleString('ja-JP')}</small></div><p>${esc(p.body||'')}</p>${(String(p.authorId)===String(me.id)||hasClientRole('SUPER_ADMIN')||hasClientRole('SCHOOL_ADMIN')||hasClientRole('GRADE_ADMIN')||hasClientRole('CLASS_ADMIN'))?`<div class="settings-actions"><button class="ban-btn" onclick="deleteBoardPost('${p.id}','${kind}')">投稿を削除</button></div>`:''}</article>`).join('')||'<div class="home-empty">掲示板への投稿はありません</div>'}
        </section>
      </div>`;
    }catch(e){toast(e.message||'掲示板を読み込めません')}
  };
  window._novaBoardRender=renderBoard;
  await renderBoard(active);
}
function boardSwitch(kind){window._novaBoardRender?.(kind)}
async function deleteBoardPost(id,kind){if(!confirm('この投稿を削除しますか？'))return;try{await api('/api/posts/'+encodeURIComponent(id),{method:'DELETE'});toast('投稿を削除しました');await window._novaBoardRender?.(kind)}catch(e){toast(e.message||'投稿を削除できません')}}
async function createBoardPost(kind){
  const title=String($('#boardTitle')?.value||'').trim(),body=String($('#boardBody')?.value||'').trim();
  if(!title||!body)return toast('タイトルと内容を入力してください');
  try{await api('/api/posts',{method:'POST',body:JSON.stringify({kind,title,body})});toast('掲示板に投稿しました');await window._novaBoardRender?.(kind)}catch(e){toast(e.message||'投稿できません')}
}
async function settings(m){
  let schoolUsers=[];
  const canSchool=hasClientRole('SCHOOL_ADMIN')||hasClientRole('SUPER_ADMIN');
  if(canSchool){try{schoolUsers=await api('/api/school/users')}catch{}}
  const schoolManage=canSchool?'<section class="glass card settings-card"><div class="settings-card-title"><b>学校管理</b><span>生徒情報・クラス移動</span></div><div class="list">'+(schoolUsers.length?schoolUsers.map(u=>'<div class="item" style="display:flex;align-items:center;justify-content:space-between;gap:12px"><div><b>'+esc(u.displayName)+'</b><div class="sub">'+esc(u.grade)+'年 '+esc(u.className)+'組 / 出席番号 '+esc(u.attendanceNo)+'</div></div><button class="ban-btn" onclick="moveSchoolUserPrompt('+JSON.stringify(u.id)+')">クラス移動</button></div>').join(''):'<div class="home-empty">生徒はいません</div>')+'</div></section>':'';
  m.innerHTML=`<div class="settings-page">
    <div class="settings-header"><div class="eyebrow">ACCOUNT SETTINGS</div><h1>設定</h1><p>Novaのアカウント情報を変更できます。</p></div>
    <form class="settings-form" onsubmit="saveProfile(event)">
      <section class="glass card settings-card">
        <div class="settings-card-title"><b>アカウント</b><span>基本情報</span></div>
        <div class="settings-avatar-row">
          <div class="avatar settings-avatar">${(window._settingsIcon||me.icon)?'<img src="'+esc(window._settingsIcon||me.icon)+'">':profileFallbackHtml()}</div>
          <label class="btn alt photo-btn">アイコン写真を変更<input id="settingsIconFile" type="file" accept="image/*" hidden onchange="settingsPhoto(event)"></label>
        </div>
        <div class="settings-grid">
          <label><span>所属学校</span><input class="input" name="schoolName" value="${esc(me.schoolName||'')}" required></label>
          <label><span>学年</span><select class="input" name="grade"><option value="1" ${me.grade==='1'?'selected':''}>1年</option><option value="2" ${me.grade==='2'?'selected':''}>2年</option><option value="3" ${me.grade==='3'?'selected':''}>3年</option></select></label>
          <label><span>クラス</span><input class="input" name="className" value="${esc(me.className||'')}" required></label>
          <label><span>姓</span><input class="input" name="lastName" value="${esc(me.lastName||'')}" required></label>
          <label><span>名</span><input class="input" name="firstName" value="${esc(me.firstName||'')}" required></label>
        </div>
      </section>
      <section class="glass card settings-card">
        <div class="settings-card-title"><b>パスワード</b><span>変更する場合のみ入力</span></div>
        <div class="settings-grid">
          <label><span>現在のパスワード</span><input class="input" type="password" name="currentPassword" autocomplete="current-password"></label>
          <label><span>新しいパスワード</span><input class="input" type="password" name="newPassword" minlength="6" autocomplete="new-password"></label>
          <label><span>新しいパスワード（確認）</span><input class="input" type="password" name="newPassword2" minlength="6" autocomplete="new-password"></label>
        </div>
      </section>
      <section class="glass card settings-card">
        <div class="settings-card-title"><b>通知・通話</b><span>アプリを開いていないときも通知できます</span></div>
        <label class="setting-check"><input id="notif" type="checkbox" ${me.settings?.notifications?'checked':''}> プッシュ通知を受け取る</label>
        <label class="setting-check"><input id="call" type="checkbox" ${me.settings?.callSound?'checked':''}> 通話着信通知を受け取る</label>
        
      </section>
      <div class="settings-actions"><button class="btn primary-btn" type="submit">変更を保存</button></div>
    </form>
    <section class="glass card settings-card legal-settings-card"><div class="settings-card-title"><b>利用規約・プライバシー</b><span>いつでも確認できます</span></div><div class="legal-settings-actions"><button type="button" class="btn alt" onclick="showLegalDocument('terms')">利用規約を見る</button><button type="button" class="btn alt" onclick="showLegalDocument('privacy')">プライバシーポリシーを見る</button></div></section>
    ${schoolManage}
    <section class="glass card settings-card mobile-account-actions"><div class="settings-card-title"><b>アカウント操作</b><span>管理者機能・ログアウト</span></div><div class="settings-actions"><button type="button" class="btn alt" onclick="${hasClientRole('SUPER_ADMIN')?"go('superadmin')":"adminPanel()"}">${hasClientRole('SUPER_ADMIN')?'管理画面':'管理'}</button><button type="button" class="btn danger" onclick="logout()">ログアウト</button></div></section>
  </div>`
}
async function moveSchoolUserPrompt(id){
  const grade=prompt('移動先の学年（1〜3）');if(grade===null)return;
  if(!['1','2','3'].includes(String(grade)))return toast('学年は1〜3です');
  const className=prompt('移動先のクラス');if(className===null)return;
  const attendanceNo=prompt('出席番号（変更しない場合は空欄）');
  try{await api('/api/school/users/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({grade,className,attendanceNo:attendanceNo||undefined})});toast('所属を変更しました');settings($("#main"))}catch(x){toast(x.message)}
}

function settingsPhoto(e){
  const f=e.target.files?.[0];if(!f)return;
  if(!f.type.startsWith('image/'))return toast('画像ファイルを選択してください');
  if(f.size>4*1024*1024)return toast('写真は4MB以下にしてください');
  const r=new FileReader();
  r.onload=()=>{
    window._settingsIcon=String(r.result||'');
    const img=document.querySelector('.settings-avatar img');
    if(img)img.src=window._settingsIcon;
    else{
      const box=document.querySelector('.settings-avatar');
      if(box)box.innerHTML='<img src="'+esc(window._settingsIcon)+'">';
    }
    toast('アイコンを選択しました。最後に「変更を保存」を押してください');
  };
  r.readAsDataURL(f);
}
async function saveProfile(e){
  e.preventDefault();
  const f=new FormData(e.target);
  const newPassword=String(f.get('newPassword')||''),newPassword2=String(f.get('newPassword2')||'');
  if(newPassword!==newPassword2)return toast('新しいパスワードが一致しません');
  if(newPassword&&newPassword.length<6)return toast('パスワードは6文字以上にしてください');
  if(newPassword&&!String(f.get('currentPassword')||''))return toast('現在のパスワードを入力してください');
  try{
    me=await api('/api/me',{method:'PATCH',body:JSON.stringify({
      schoolName:String(f.get('schoolName')||'').trim(),
      grade:String(f.get('grade')||''),
      className:String(f.get('className')||'').trim(),
      lastName:String(f.get('lastName')||'').trim(),
      firstName:String(f.get('firstName')||'').trim(),
      icon:window._settingsIcon??me.icon,
      currentPassword:String(f.get('currentPassword')||''),
      newPassword
      ,settings:{notifications:$('#notif')?.checked??true,callSound:$('#call')?.checked??true}
    })});
    window._settingsIcon=undefined;
    persistUser(me);
    toast('設定を保存しました');
    render(true);
  }catch(x){toast(x.message)}
}

document.addEventListener('click',e=>{
  const b=e.target.closest?.('.school-option');
  if(!b)return;
  e.preventDefault();
  e.stopPropagation();
  const name=b.dataset.schoolName||b.textContent.trim();
  if(b.dataset.schoolId!==undefined)pickSchool(b.dataset.schoolId,name);
  else pickLoginSchool(name);
},true);
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});render();
