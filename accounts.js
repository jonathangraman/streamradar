import {client,initialSession,recoveryRequested,callbackError,googleAvailable} from './auth-client.js';
import {CloudLibrary,mergeGuestLibrary} from './library-sync.js';
import {emptyLibrary,escapeHTML as esc} from './core.js';

export const accountState={user:null,cloud:null,epoch:0};
export function mountAccounts({readGuest,setLibrary,validateLibrary,toast,onIdentityChange=()=>{},onPreferencesRefresh=()=>{},openDialog=(dialog,open)=>open()}){
  const dialog=document.getElementById('account-dialog'),content=document.getElementById('account-content');
  let mode=recoveryRequested?'password':'signin',status='',busy=false,identity,googleEnabled=false;
  const message=text=>{const target=document.getElementById('account-message');if(target)target.textContent=text;};
  const render=()=>{
    document.querySelectorAll('[data-account-open]').forEach(b=>{b.textContent=accountState.user?'Account':b.dataset.accountOpen||'Sign in';});
    const social=!accountState.user&&['signin','signup'].includes(mode);
    dialog.classList.toggle('account-auth',!accountState.user||mode==='password');
    document.getElementById('account-title').textContent=mode==='password'?'Reset password':accountState.user?'Your account':mode==='signup'?'Make StreamRadar yours':mode==='reset'?'Reset your password':'Welcome back';
    if(accountState.user&&mode!=='password'){
      const guest=readGuest(),count=new Set([...guest.watchlist,...guest.seen].map(x=>x.type+':'+x.id)).size;
      content.innerHTML=`<p class="account-email">${esc(accountState.user.email)}</p><p id="account-sync-status" role="status">${esc(status)}</p><div class="account-actions"><button class="btn-main" data-account-action="sync">Sync now</button><button class="text-button" data-account-action="signout">Sign out</button></div><section class="account-import"><h3>Browser saves</h3><p>${count?count+' titles saved here. ':''}${count||guest.dismissed.length?'Import only your own saves.':'No browser saves to import.'}</p><button class="text-button" data-account-action="import" ${!count&&!guest.dismissed.length?'disabled':''}>Import this browser’s saves</button></section><p id="account-message" role="status"></p>`;
    }else{
      const password=mode!=='reset';
      content.innerHTML=`${social?`<p class="account-intro">Your entertainment. All in one place.</p><div class="account-social" ${googleEnabled?'':'hidden'}><button type="button" class="account-google" data-account-action="google"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 48 48"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.1v5.1h6.6c3.9-3.6 6.1-8.8 6.1-14.9Z"/><path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.6-4.9l-6.6-5.1c-1.8 1.2-4.2 2-7 2-5.3 0-9.9-3.6-11.5-8.5H5.7v5.3A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.5 27.5a12 12 0 0 1 0-7V15.2H5.7a20 20 0 0 0 0 17.6Z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.7A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.7 15.2l6.8 5.3C14.1 15.6 18.7 12 24 12Z"/></svg><span>Continue with Google</span></button><div class="account-divider"><span>OR ${mode==='signup'?'SIGN UP':'SIGN IN'} WITH EMAIL</span></div></div>`:''}<form id="account-form">${mode==='password'?'':'<label for="account-email">Email<input id="account-email" type="email" name="email" autocomplete="email" maxlength="254" required></label>'}${password?`<label for="account-password">${mode==='password'?'New password':'Password'}<input id="account-password" name="password" type="password" autocomplete="${mode==='signin'?'current-password':'new-password'}" ${mode==='signin'?'':'minlength="10"'} maxlength="128" required><button type="button" class="account-password-toggle" data-account-action="toggle-password" aria-pressed="false" aria-controls="account-password">Show</button></label>`:''}<button class="btn-main" type="submit">${mode==='signup'?'Create private account':mode==='reset'?'Send reset link':mode==='password'?'Save new password':'Sign in'}</button></form><p id="account-message" role="status"></p><div class="account-actions">${mode==='signin'?'<button class="text-button" data-account-action="signup">Create an account</button><button class="text-button" data-account-action="reset">Forgot password?</button>':mode==='password'?'':'<button class="text-button" data-account-action="signin">Back to sign in</button>'}</div>`;
    }
    if(social)content.insertAdjacentHTML('beforeend',`<button type="button" class="account-guest" data-account-close>Continue as guest →</button>`);
  };
  const cloud=new CloudLibrary({client,storage:localStorage,onChange:next=>{
    try{setLibrary(validateLibrary(next));}catch{status='Could not read the cloud library. Your existing data has not been deleted.';render();}
  },onStatus:text=>{status=text;const el=document.getElementById('account-sync-status');if(el)el.textContent=text;}});
  accountState.cloud=cloud;
  async function select(session){
    const user=session?.user||null;
    if(identity===user?.id)return;
    identity=user?.id;accountState.epoch++;accountState.user=user;
    status=user?'Loading library…':'';
    setLibrary(emptyLibrary());render();void onIdentityChange(user);
    if(user)await cloud.select(user);
    else{await cloud.select(null);setLibrary(readGuest());}
    render();
  }
  document.addEventListener('click',async event=>{
    if(event.target.closest('[data-account-open]')){mode=recoveryRequested&&mode==='password'?'password':'signin';render();openDialog(dialog,()=>dialog.showModal());return;}
    if(event.target.closest('[data-account-close]')){dialog.close();return;}
    const action=event.target.closest('[data-account-action]')?.dataset.accountAction;
    if(!action||busy)return;
    if(action==='toggle-password'){const input=document.getElementById('account-password'),button=event.target.closest('[data-account-action]');const shown=input.type==='password';input.type=shown?'text':'password';button.textContent=shown?'Hide':'Show';button.setAttribute('aria-pressed',String(shown));return;}
    if(['signin','signup','reset'].includes(action)){mode=action;render();return;}
    busy=true;
    try{
      if(action==='google'){
        const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/',scopes:'openid email profile'}});if(error)throw error;
      }
      if(action==='sync'){await Promise.all([cloud.sync(),onPreferencesRefresh()]);message(status);}
      if(action==='import'){
        const next=mergeGuestLibrary(cloud.library,readGuest());cloud.save(next);setLibrary(next);await cloud.sync();message('Browser saves imported. '+status);
      }
      if(action==='signout'){
        await cloud.sync();const pending=Object.keys(cloud.pending).length;
        const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;
        await select(null);dialog.close();toast(pending?'Signed out. Pending changes will resume when you sign back in.':'Signed out.');
      }
    }catch(error){message(error.message||'Please try again.');}finally{busy=false;}
  });
  dialog.addEventListener('submit',async event=>{
    if(event.target.id!=='account-form')return;event.preventDefault();if(busy)return;
    const form=new FormData(event.target),email=String(form.get('email')||'').trim().toLowerCase(),password=String(form.get('password')||'');
    busy=true;event.target.querySelector('button').disabled=true;message('Please wait…');
    try{
      if(mode==='reset'){
        const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/'});if(error)throw error;
        message('If an account exists, a password reset link will arrive by email.');
      }else if(mode==='password'){
        const {error}=await client.auth.updateUser({password});if(error)throw error;mode='signin';render();message('Password updated.');
      }else{
        const result=mode==='signup'?await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/'}}):await client.auth.signInWithPassword({email,password});
        if(result.error)throw result.error;
        if(result.data.session){await select(result.data.session);render();message('Signed in.');}
        else message('Check your email to confirm your account, then sign in.');
      }
    }catch(error){message(error.message||'Could not sign in. Please try again.');}finally{busy=false;content.querySelector('#account-form button')?.removeAttribute('disabled');content.querySelectorAll('[data-account-action]').forEach(b=>{if(b.dataset.accountAction!=='import')b.disabled=false;});}
  });
  // Auth callbacks must stay synchronous; database work runs outside the auth lock.
  client.auth.onAuthStateChange((event,session)=>{setTimeout(()=>{
    if(event==='PASSWORD_RECOVERY'){mode='password';render();if(!dialog.open)dialog.showModal();}
    void select(session);
  },0);});
  const refresh=()=>{if(accountState.user&&document.visibilityState==='visible'){void cloud.sync();void onPreferencesRefresh();}};
  void googleAvailable.then(enabled=>{googleEnabled=enabled;const panel=content.querySelector('.account-social');if(panel)panel.hidden=!enabled;});
  window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);setInterval(refresh,30000);
  void select(initialSession).then(()=>{render();if(recoveryRequested||callbackError){dialog.showModal();if(callbackError)message(callbackError);}});
}
