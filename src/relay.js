import Peer from 'peerjs';

// Liaison site ↔ overlays OBS, même sur des navigateurs différents (Opera + OBS).
// Connexion directe (WebRTC) entre l'onglet du site (hôte) et les sources navigateur (clients) ;
// le serveur public PeerJS ne sert qu'à les mettre en relation, aucun contenu n'y transite.
export const newRoom = () => Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 8);
const idOf = (room) => `spz-${room}`;

export function createHost(room, onStatus = () => {}) {
  let peer = null; let dead = false; let timer = null;
  const conns = new Set(); const last = {};
  const open = () => {
    if (dead) return;
    try {
      peer = new Peer(idOf(room));
      peer.on('open', () => onStatus('on'));
      peer.on('connection', (c) => {
        conns.add(c);
        c.on('open', () => { Object.values(last).forEach((m) => { try { c.send(m); } catch (e) { /* ignore */ } }); onStatus(`on:${conns.size}`); });
        const drop = () => { conns.delete(c); onStatus(`on:${conns.size}`); };
        c.on('close', drop); c.on('error', drop);
      });
      peer.on('disconnected', () => { if (!dead) { try { peer.reconnect(); } catch (e) { /* ignore */ } } });
      peer.on('error', () => { onStatus('error'); try { peer.destroy(); } catch (e) { /* ignore */ } clearTimeout(timer); timer = setTimeout(open, 6000); });
    } catch (e) { onStatus('error'); timer = setTimeout(open, 6000); }
  };
  open();
  return {
    send(msg) {
      if (msg.type !== 'time') last[msg.type] = msg;
      conns.forEach((c) => { if (c.open) { try { c.send(msg); } catch (e) { /* ignore */ } } });
    },
    destroy() { dead = true; clearTimeout(timer); try { peer?.destroy(); } catch (e) { /* ignore */ } }
  };
}

export function createClient(room, onMessage, onStatus = () => {}) {
  let peer = null; let dead = false; let timer = null;
  const connect = () => {
    if (dead) return;
    try {
      peer = new Peer();
      peer.on('open', () => {
        const c = peer.connect(idOf(room), { reliable: true });
        c.on('open', () => onStatus('on'));
        c.on('data', (d) => onMessage(d));
        const retry = () => { onStatus('retry'); try { peer.destroy(); } catch (e) { /* ignore */ } clearTimeout(timer); timer = setTimeout(connect, 3000); };
        c.on('close', retry); c.on('error', retry);
      });
      peer.on('error', () => { onStatus('retry'); try { peer.destroy(); } catch (e) { /* ignore */ } clearTimeout(timer); timer = setTimeout(connect, 3000); });
    } catch (e) { timer = setTimeout(connect, 3000); }
  };
  connect();
  return () => { dead = true; clearTimeout(timer); try { peer?.destroy(); } catch (e) { /* ignore */ } };
}

// Abonnement commun aux overlays : BroadcastChannel (même navigateur) + relais (autre navigateur)
export function subscribeFeed(handler, onStatus) {
  let bc = null;
  try { bc = new BroadcastChannel('spotizer-np'); bc.onmessage = (e) => handler(e.data); } catch (e) { /* ignore */ }
  const room = new URLSearchParams(window.location.search).get('room');
  const stop = room ? createClient(room, handler, onStatus) : null;
  return () => { try { bc?.close(); } catch (e) { /* ignore */ } if (stop) stop(); };
}
