/* v0.28 · 账号（Supabase Auth REST，不引 SDK）、测试账号、设置页。
   只做账号：收藏、历史、点评仍只存本机。会话存在 U.auth。 */

/* pure */
const AUTH_ERRORS={invalid_credentials:"Email or password is wrong.",user_already_exists:"That email already has an account. Log in instead.",
  email_exists:"That email already has an account. Log in instead.",email_not_confirmed:"Confirm your email first. Check your inbox.",
  over_email_send_rate_limit:"Too many emails sent. Try again later.",over_request_rate_limit:"Too many tries. Wait a minute and try again.",
  email_address_not_authorized:"We can't send email to this address yet.",email_address_invalid:"That email address doesn't look right.",
  otp_expired:"That code is wrong or expired.",same_password:"Use a password you haven't used here before.",signup_disabled:"New sign-ups are closed right now."};
const authError=(body,status)=>AUTH_ERRORS[body&&(body.error_code||body.code)]||(body&&(body.msg||body.message||body.error_description))||`Something went wrong (${status}).`;
const toSession=(j,now=Date.now())=>({access:j.access_token,refresh:j.refresh_token,exp:now+(j.expires_in||3600)*1000,
  id:j.user?.id,email:j.user?.email||"",role:j.user?.app_metadata?.role||""});
const stale=(a,now=Date.now())=>!a||a.exp-now<60000;
function checkForm(mode,f){if(mode!=="reset"&&!/^\S+@\S+\.\S+$/.test(f.email))return "Enter your email address.";
  if(mode==="reset"&&!/^\d{6,10}$/.test(f.code))return "Enter the code from the email.";
  if(mode!=="forgot"&&f.password.length<6)return "Use at least 6 characters for the password.";
  if((mode==="signup"||mode==="reset")&&f.password!==f.confirm)return "The two passwords don't match.";return ""}
/* end pure */

const SUPA={url:window.FOODY_KEYS?.supaUrl||"",key:window.FOODY_KEYS?.supaAnon||""};
const hasAuth=()=>!!(SUPA.url&&SUPA.key);
const isTester=()=>U.auth?.role==="tester";
/* 演示按钮靠 body.tester 显示，见 ext.css */
/* 没配账号（网页演示版）时，演示按钮对所有人开放 */
const paintRole=()=>document.body.classList.toggle("tester",isTester()||!hasAuth());

async function supa(path,{method="POST",body,token}={}){
  let r;try{r=await fetch(SUPA.url+path,{method,headers:{apikey:SUPA.key,"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined})}
  catch(e){throw Object.assign(new Error("Can't reach the server. Check your connection."),{status:0})}
  const text=await r.text();let j={};try{j=text?JSON.parse(text):{}}catch(e){}
  if(!r.ok)throw Object.assign(new Error(authError(j,r.status)),{status:r.status});return j}
function setSession(a){if(a)U.auth=a;else delete U.auth;save();paintRole()}
let refreshing=null; /* refresh token 只能用一次，同时只发一个请求 */
function freshToken(){if(!U.auth)return Promise.resolve(null);if(!stale(U.auth))return Promise.resolve(U.auth.access);
  return refreshing||(refreshing=supa("/auth/v1/token?grant_type=refresh_token",{body:{refresh_token:U.auth.refresh}})
    .then(j=>{setSession(toSession(j));return U.auth.access},e=>{if(e.status===400||e.status===401||e.status===403){setSession(null);toast("Please log in again")}return null})
    .finally(()=>refreshing=null))}
/* 打开 App 时取一次最新资料：SQL 里改的测试身份立即生效 */
async function syncUser(){if(!hasAuth()||!U.auth)return;const t=await freshToken();if(!t)return;
  try{const u=await supa("/auth/v1/user",{method:"GET",token:t});const was=isTester();setSession({...U.auth,email:u.email||U.auth.email,role:u.app_metadata?.role||""});if(was!==isTester()||S.screen==="settings")render()}
  catch(e){if(e.status===401||e.status===403){setSession(null);render()}}}

/* ---------- 登录页 ---------- */
/* 忘记密码要邮件里带验证码：Supabase 配好自己的 SMTP、在 Reset Password 模板加 {{ .Token }} 后改成 true */
const RESET_ON=false;
let AU=null;
const TITLES={login:["Welcome back","Log in"],signup:["Create your account","Sign up"],forgot:["Reset your password","Email me a code"],reset:["Check your email","Set new password"]};
function authHTML(){const m=AU.mode,[h,btn]=TITLES[m]||[],f=(id,label,type,auto,extra="")=>`<label class="aflabel" for="${id}">${label}</label><input id="${id}" name="${id}" type="${type}" autocomplete="${auto}" ${extra} value="${esc(AU[id]||"")}">`;
  const top=`<div class="rvtop">${AU.closable?`<button class="cbtn press" data-au="close" aria-label="Close">${ic("close")}</button>`:"<span></span>"}</div>`;
  if(m==="sent")return `${top}<div class="rvthanks"><h2>Confirm your email</h2><p>We sent a link to ${esc(AU.email)}. Open it, then come back and log in.</p></div>
    <div class="rvfoot"><button class="pill pri press" data-au="login">Log in</button></div>`;
  return `${top}<form class="afbody" novalidate><h2>${h}</h2>
    ${m==="reset"?`<p class="hint">Enter the code we sent to ${esc(AU.email)}.</p>${f("code","Code","text","one-time-code",'inputmode="numeric"')}`:f("email","Email","email","email",'autocapitalize="off" spellcheck="false"')}
    ${m==="forgot"?"":f("password",m==="reset"?"New password":"Password","password",m==="login"?"current-password":"new-password")}
    ${m==="signup"||m==="reset"?f("confirm","Confirm password","password","new-password"):""}
    <p class="aferr" role="alert">${esc(AU.err||"")}</p>
    <button class="pill pri press" type="submit"${AU.busy?" disabled":""}>${AU.busy?"Working…":btn}</button>
    ${m==="login"?`${RESET_ON?`<button class="link" type="button" data-au="forgot">Forgot password?</button>`:""}<button class="link" type="button" data-au="signup">New here? Sign up</button>`
      :`<button class="link" type="button" data-au="login">Back to log in</button>`}</form>
    <div class="rvfoot">${AU.closable?"":`<button class="link" data-au="guest">Continue as guest</button><small class="rvneed" style="visibility:visible">Your saved places and reviews stay on this phone.</small>`}</div>`}
const authPaint=()=>{const r=$("authroot");if(r)r.innerHTML=authHTML()};
function openAuth(closable,mode="login"){if($("authroot")||!hasAuth())return;AU={mode,closable,email:"",password:"",confirm:"",code:"",err:"",busy:false};
  const r=document.createElement("div");r.id="authroot";r.className="review auth";r.setAttribute("role","dialog");r.setAttribute("aria-modal","true");r.setAttribute("aria-label","Account");
  $("phone").append(r);authPaint()}
function closeAuth(){$("authroot")?.remove();AU=null;render()}
/* 新账号接着做口味问卷；开了邮箱确认时，问卷留到该邮箱第一次登录。
   已有答案时预先选好，可以直接关掉保留原样 */
function signedIn(j,isNew){setSession(toSession(j));U.guest=false;const ask=isNew||(U.quizFor&&U.quizFor===U.auth.email);if(ask)delete U.quizFor;save();closeAuth();
  if(ask&&!$("quizroot").innerHTML)quiz(!U.prefs);toast("You're logged in")}
async function submitAuth(){if(AU.busy)return;const m=AU.mode;AU.email=(AU.email||"").trim();AU.err=checkForm(m,AU);if(AU.err)return authPaint();
  AU.busy=true;authPaint();const me=AU;
  try{const creds={email:AU.email,password:AU.password};
    if(m==="login"){const j=await supa("/auth/v1/token?grant_type=password",{body:creds});if(AU===me)signedIn(j)}
    else if(m==="signup"){const j=await supa("/auth/v1/signup",{body:creds});if(AU!==me)return;if(j.access_token)return signedIn(j,true);
      U.quizFor=AU.email.toLowerCase();save();
      Object.assign(AU,{mode:"sent",password:"",confirm:""})}
    else if(m==="forgot"){await supa("/auth/v1/recover",{body:{email:AU.email}});Object.assign(AU,{mode:"reset",password:"",confirm:""})}
    else{/* 验证码换会话（只用一次），再改密码 */
      AU.session=AU.session||await supa("/auth/v1/verify",{body:{type:"recovery",email:AU.email,token:AU.code}});
      await supa("/auth/v1/user",{method:"PUT",token:AU.session.access_token,body:{password:AU.password}});if(AU===me)signedIn(AU.session)}}
  catch(e){if(AU===me)AU.err=e.message}
  if(AU===me){AU.busy=false;authPaint()}}
document.addEventListener("input",e=>{if(AU&&e.target.closest("#authroot"))AU[e.target.name]=e.target.value});
document.addEventListener("submit",e=>{if(e.target.closest("#authroot")){e.preventDefault();submitAuth()}});

/* ---------- 设置页 ---------- */
let NOTIF="";
const LNP=()=>{try{return NATIVE&&Capacitor.Plugins.LocalNotifications}catch(e){return null}};
async function readNotif(){const LN=LNP();const v=LN?(await LN.checkPermissions().catch(()=>({}))).display||"":"web";if(v!==NOTIF){NOTIF=v;if(S.screen==="settings")render()}}
const setRow=(label,value)=>`<div class="srow"><span>${label}</span>${value}</div>`;
function SETTINGS(){readNotif();const a=U.auth;
  return `<div class="backrow">${backBtn()}</div><h1 style="margin-top:12px">Settings</h1>
  <h3 class="sethead">Account</h3><div class="rows">${a?`${setRow("Email",`<small class="setmail">${esc(a.email)}</small>`)}${isTester()?setRow("Role","<small>Tester</small>"):""}
      ${setRow("Log out",`<button class="fchip press" data-set="logout">Log out</button>`)}${setRow("Delete account",`<button class="fchip press danger" data-set="delete">Delete</button>`)}`
    :hasAuth()?setRow("Guest",`<button class="fchip press" data-set="login">Log in or sign up</button>`):setRow("Guest","<small>Accounts aren't set up in this build</small>")}</div>
  <h3 class="sethead">App</h3><div class="rows">${setRow("Location",`<button class="link" data-loc>${esc(areaName())} ›</button>`)}
    ${setRow("Notifications",NOTIF==="granted"?"<small>On</small>":NOTIF==="denied"?"<small>Off. Turn on in your phone's Settings.</small>":NOTIF==="web"?"<small>Available in the phone app</small>":`<button class="fchip press" data-set="notify">Turn on</button>`)}</div>
  <h3 class="sethead">About</h3><div class="rows">${setRow("Version","<small>Foody v0.28</small>")}</div>
  <p class="hint">Saved places, history, reviews and your photo stay on this phone. They don't sync to your account yet.</p>
  ${isTester()?`<h3 class="sethead">Testing</h3><div class="rows">${setRow("Review my last meal now",`<button class="fchip press" data-set="review">Open</button>`)}${setRow("Reset demo data",`<button class="fchip press danger" data-set="reset">Reset</button>`)}</div>`:""}`}
/* 危险操作点两次 */
const armed=(b,again)=>{if(b.dataset.armed)return true;b.dataset.armed=1;b.textContent=again;setTimeout(()=>{if(b.isConnected)render()},4000);return false};
async function settingsAct(b){const k=b.dataset.set;
  if(k==="login")return openAuth(true);
  if(k==="notify"){await LNP()?.requestPermissions().catch(()=>{});return readNotif()}
  if(k==="review"){const h=U.history[0];return h?openReview(h.n,h.t):toast("No meals yet")}
  if(k==="reset"){if(!armed(b,"Tap again"))return;try{localStorage.removeItem(KEY)}catch(e){}return location.reload()}
  if(k==="logout"){const t=U.auth.access;setSession(null);U.guest=true;save();render();supa("/auth/v1/logout",{token:t}).catch(()=>{});return toast("Logged out")}
  if(k==="delete"){if(!armed(b,"Tap again to delete"))return;b.disabled=true;
    try{const t=await freshToken();if(!t)throw new Error("Please log in again, then delete.");
      await supa("/rest/v1/rpc/delete_account",{token:t,body:{}});setSession(null);U.guest=true;save();render();toast("Account deleted")}
    catch(e){render();toast(e.status===404?"Account deletion isn't set up yet":e.message)}}}
$("view").addEventListener("click",e=>{const t=e.target;let b;
  if(t.closest('[data-act="settings"]')){e.stopImmediatePropagation();S.tab="home";S.stack=["me"];return show("settings")}
  if(b=t.closest("[data-set]"))settingsAct(b)},true);
document.addEventListener("click",e=>{const b=e.target.closest("[data-au]");if(!b||!AU)return;const a=b.dataset.au;
  if(a==="close")return closeAuth();
  if(a==="guest"){U.guest=true;save();return closeAuth()}
  Object.assign(AU,{mode:a,err:"",busy:false,password:"",confirm:"",code:"",session:null});authPaint()});

paintRole();
if(hasAuth()&&!U.auth&&!U.guest)openAuth(false);
syncUser();
document.addEventListener("visibilitychange",()=>{if(!document.hidden)syncUser()});
