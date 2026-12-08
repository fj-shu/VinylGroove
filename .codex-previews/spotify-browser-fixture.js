(() => {
  const qa = window.__qa = { events: [], contexts: [], sequence: 0, current: null, active: null };
  const Context = window.AudioContext;
  window.AudioContext = class extends Context {
    constructor(...args) {
      super(...args);
      this.probe = this.createAnalyser();
      qa.contexts.push(this);
    }
    createGain() {
      const gain = super.createGain();
      const connect = gain.connect.bind(gain);
      gain.connect = (destination, ...args) => {
        if (destination === this.destination) connect(this.probe);
        return connect(destination, ...args);
      };
      return gain;
    }
  };
  localStorage.setItem('wax.spotify.clientId', 'a'.repeat(32));
  if(sessionStorage.getItem('qa-no-auth')!=='true')localStorage.setItem('wax.spotify.token', JSON.stringify({access_token:'local-browser-fixture-only',expires_at:Date.now()+3600000}));
  const tracks = [1,2,3,4].map(n=>({id:String(n),uri:'spotify:track:'+n,name:'Browser song '+n,duration_ms:120000}));
  const album = {id:'a'.repeat(22),uri:'spotify:album:'+'a'.repeat(22),name:'Browser test album',artists:[{name:'Browser test artist'}],images:[],release_date:'2026-01-01',total_tracks:4,label:'Acceptance fixture',tracks:{items:tracks,next:null,total:4}};
  window.Spotify = {Player:class {
    constructor(options) { this.options=options;this.listeners={};this.id='fixture-device-'+(++qa.sequence);this.state=null;this.connected=false;qa.current=this;qa.events.push({event:'create',id:this.id}); }
    addListener(event,callback) { (this.listeners[event]??=new Set()).add(callback);return true; }
    removeListener(event,callback) { this.listeners[event]?.delete(callback);return true; }
    emit(event,value) { this.listeners[event]?.forEach(callback=>callback(value)); }
    async connect() {this.options.getOAuthToken(()=>{});this.connected=true;setTimeout(()=>this.emit('ready',{device_id:this.id}),50);return true;}
    disconnect() {this.connected=false;qa.events.push({event:'disconnect',id:this.id});}
    async activateElement() {}
    async getCurrentState() {return this.state;}
    async pause() {qa.events.push({event:'pause',id:this.id});if(this.state){this.state={...this.state,paused:true};this.emit('player_state_changed',this.state);}}
    async resume() {if(this.state){this.state={...this.state,paused:false};this.emit('player_state_changed',this.state);}}
    async seek(position) {if(this.state){this.state={...this.state,position};this.emit('player_state_changed',this.state);}}
  }};
  const nativeFetch=window.fetch.bind(window);
  window.fetch=async (input,options={})=>{
    const url=new URL(typeof input==='string'?input:input.url,location.href);
    if(url.hostname==='accounts.spotify.com')throw Error('OAuth network disabled in local fixture');
    if(url.hostname!=='api.spotify.com')return nativeFetch(input,options);
    const path=url.pathname.slice(3);qa.events.push({event:'api',path,method:options.method??'GET'});
    let body={};
    if(path==='/me') body={product:'premium'};
    else if(path==='/search')body={albums:{items:[album],next:null}};
    else if(path.startsWith('/albums/'))body=album;
    else if(path==='/me/player/devices')body={devices:qa.current?.connected&&qa.current.id!==qa.expiredId?[{id:qa.current.id,name:'VinylGroove Turntable',is_active:qa.active===qa.current.id,is_restricted:false}]:[]};
    else if(path==='/me/player'&&options.method==='PUT'){const id=JSON.parse(options.body).device_ids[0];if(id===qa.expiredId)return new Response(JSON.stringify({error:{message:'Device not found'}}),{status:404});qa.active=id;return new Response(null,{status:204});}
    else if(path==='/me/player/play') {
      const command=JSON.parse(options.body),track=tracks.find(t=>t.uri===command.uris[0]);
      qa.current.state={paused:false,position:command.position_ms,duration:track.duration_ms,track_window:{current_track:track}};
      qa.current.emit('player_state_changed',qa.current.state);
      return new Response(null,{status:204});
    } else return new Response(null,{status:204});
    return new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});
  };
})();
