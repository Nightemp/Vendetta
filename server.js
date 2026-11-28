const http = require('http');
const { WebSocketServer } = require('ws');

const srv = http.createServer((q, r) => r.end('ok'));
const wss = new WebSocketServer({ server: srv });
let waiting = null;

wss.on('connection', ws => {
  ws.on('message', m => {
    let d;
    try { d = JSON.parse(m); } catch { return; }
    if (d.t === 'find') {
      if (waiting && waiting !== ws && waiting.readyState === 1) {
        ws.o = waiting; waiting.o = ws;
        waiting.send(JSON.stringify({ t: 'start', side: 0 }));
        ws.send(JSON.stringify({ t: 'start', side: 1 }));
        waiting = null;
      } else waiting = ws;
    } else if (ws.o && ws.o.readyState === 1) {
      ws.o.send(m.toString());
    }
  });
  ws.on('close', () => {
    if (waiting === ws) waiting = null;
    if (ws.o && ws.o.readyState === 1) { ws.o.send('{"t":"left"}'); ws.o.o = null; }
  });
});

srv.listen(process.env.PORT || 3000);
