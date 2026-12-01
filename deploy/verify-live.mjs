import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'

const origin = process.argv[2] || 'https://tongji.zyfan.zone'
const clients = []
async function waitFor(check, label) {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    const result = check()
    if (result) return result
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  throw new Error('Timed out: ' + label)
}
async function connect() {
  const controller = new AbortController()
  const client = {controller, events: [], error: null}
  clients.push(client)
  const response = await fetch(origin + '/__campus/chat?instance=' + randomUUID(), {
    headers: {Accept: 'text/event-stream'}, signal: controller.signal,
  })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/event-stream/)
  client.task = (async () => {
    const decoder = new TextDecoder()
    let pending = ''
    for await (const chunk of response.body) {
      pending += decoder.decode(chunk, {stream: true}).replace(/\r/g, '')
      let end
      while ((end = pending.indexOf('\n\n')) >= 0) {
        const block = pending.slice(0, end)
        pending = pending.slice(end + 2)
        const data = block.split('\n').find(line => line.startsWith('data: '))
        if (data) client.events.push({event: /^event: (.+)$/m.exec(block)?.[1] || 'message', data: JSON.parse(data.slice(6))})
      }
    }
  })().catch(error => {if (!controller.signal.aborted) client.error = error})
  client.welcome = await waitFor(() => client.events.find(e => e.event === 'welcome')?.data, 'welcome')
  return client
}
async function move(client, x, seq) {
  const response = await fetch(origin + '/__campus/world', {
    method: 'POST', headers: {'Content-Type': 'application/json', Origin: origin},
    body: JSON.stringify({id: client.welcome.id, token: client.welcome.token, seq, op: 'move',
      state: {name: 'Deployment probe', x, y: 0, z: 19000, yaw: 0, action: 'walk', gait: 1}}),
    signal: AbortSignal.timeout(15000),
  })
  assert.equal(response.status, 204)
}
const sees = (client, peer, x) => client.events.some(e => e.event === 'world' && e.data.players.some(([id, state]) => id === peer.welcome.id && state?.x === x))
const watchdog = setTimeout(() => {console.error('Verification exceeded 60 seconds'); process.exit(1)}, 60000)
try {
  for (const path of ['/index.html', '/campus/campus.json']) {
    const response = await fetch(origin + (path === '/index.html' ? '/' : path), {signal: AbortSignal.timeout(15000)})
    assert.equal(response.status, 200)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(new URL('../dist' + path, import.meta.url)))
  }
  console.log('PASS: HTTPS homepage and campus manifest match local build')
  const a = await connect(), b = await connect()
  assert.notEqual(a.welcome.id, b.welcome.id)
  await move(a, 19000, 1)
  await waitFor(() => sees(b, a, 19000), 'A to B position')
  await move(b, 19010, 1)
  await waitFor(() => sees(a, b, 19010), 'B to A position')
  await move(a, 19001, 2)
  await waitFor(() => sees(b, a, 19001), 'A movement update')
  console.log('PASS: two independent clients exchange live positions and movement')
  b.controller.abort()
  await waitFor(() => a.events.some(e => e.event === 'world' && e.data.players.some(([id, state]) => id === b.welcome.id && state === null)), 'disconnect propagation')
  for (const client of clients) if (client.error) throw client.error
  console.log('PASS: disconnect propagates to remaining client')
} finally {
  clients.forEach(client => client.controller.abort())
  await Promise.allSettled(clients.map(client => client.task))
  clearTimeout(watchdog)
}
