// The direct line between the phones of a group (WebRTC). Public relays only introduce the phones to each other:
// the introduction is encrypted with the group's code, and the scores never pass through a relay.
const net = { peers: 0, blocked: false, room: null, action: null, turn: 0, code: null };

async function connect(code, { fullDocument, receive, changed }) {
  await disconnect();
  const turn = ++net.turn;
  net.code = code; net.blocked = false;
  try {
    const { joinRoom } = await import("./vendor/p2p.js");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("flop7:" + code));
    if (turn !== net.turn) return;
    const roomId = Array.from(new Uint8Array(digest).slice(0, 16), b => b.toString(16).padStart(2, "0")).join("");
    const room = net.room = joinRoom({ appId: "gaffagnu.github.io/Flop7", password: code, identity: "none", relayConfig: { warnOnRelayFailure: false } }, roomId);
    const action = net.action = room.makeAction("records");
    const count = () => { if (turn === net.turn) { net.peers = Object.keys(room.getPeers()).length; if (net.peers) net.blocked = false; changed(); } };
    action.onMessage((records, { peerId }) => { if (turn === net.turn) receive(records, peerId); });
    room.onPeerJoin(({ peerId }) => { count(); action.send(fullDocument(), { target: peerId }).catch(() => {}); });
    room.onPeerLeave(count);
    room.onError(error => { if (error.code === "peer-connect-failed" && !net.peers) { net.blocked = true; count(); } });
  } catch { /* offline: the page connects when it is back */ }
}
async function disconnect() {
  net.turn++;
  const { room } = net;
  net.room = net.action = null; net.peers = 0;
  if (room) await room.leave().catch(() => {});
}
// Passes changes on to all the others, but not back to the phone that they came from.
function broadcast(records, from) {
  if (!net.action || !Object.keys(records).length) return;
  const target = Object.keys(net.room.getPeers()).filter(id => id !== from);
  if (target.length) net.action.send(records, { target }).catch(() => {});
}
