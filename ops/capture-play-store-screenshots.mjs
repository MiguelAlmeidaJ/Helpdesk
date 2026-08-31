import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const targetUrl = process.argv[2] || 'http://127.0.0.1:8093/';
const outputDirectory = resolve(process.argv[3] || 'apps/mobile/store-assets/play-listing/raw');
const debugPort = 9226;
const profileDirectory = join(tmpdir(), `n3-helpdesk-store-${Date.now()}`);

mkdirSync(outputDirectory, { recursive: true });

const browser = spawn(edgePath, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${profileDirectory}`,
  'about:blank',
], { stdio: 'ignore', windowsHide: true });

const delay = (milliseconds) => new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));

async function getDebugTarget() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === 'page');
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      // Edge is still starting.
    }
    await delay(250);
  }
  throw new Error('Edge DevTools did not become available.');
}

function connectCdp(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  const pending = new Map();
  let nextId = 1;

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const { resolveCommand, rejectCommand } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) rejectCommand(new Error(message.error.message));
    else resolveCommand(message.result || {});
  });

  const opened = new Promise((resolveOpen, rejectOpen) => {
    socket.addEventListener('open', resolveOpen, { once: true });
    socket.addEventListener('error', rejectOpen, { once: true });
  });

  return {
    opened,
    close: () => socket.close(),
    command(method, params = {}) {
      const id = nextId;
      nextId += 1;
      return new Promise((resolveCommand, rejectCommand) => {
        pending.set(id, { resolveCommand, rejectCommand });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

const captures = [
  {
    file: 'phone-01-login-portrait-1080x1920.png',
    width: 540,
    height: 960,
    scale: 2,
    mobile: true,
  },
  {
    file: 'phone-02-login-validation-1080x1920.png',
    width: 540,
    height: 960,
    scale: 2,
    mobile: true,
    interact: true,
  },
  {
    file: 'tablet-7-01-login-portrait-1200x1920.png',
    width: 600,
    height: 960,
    scale: 2,
    mobile: true,
  },
  {
    file: 'tablet-10-01-login-landscape-1920x1200.png',
    width: 960,
    height: 600,
    scale: 2,
    mobile: true,
  },
  {
    file: 'chromebook-01-login-1920x1080.png',
    width: 1920,
    height: 1080,
    scale: 1,
    mobile: false,
  },
];

let cdp;
try {
  const target = await getDebugTarget();
  cdp = connectCdp(target.webSocketDebuggerUrl);
  await cdp.opened;
  await cdp.command('Page.enable');
  await cdp.command('Runtime.enable');

  for (const capture of captures) {
    await cdp.command('Emulation.setDeviceMetricsOverride', {
      width: capture.width,
      height: capture.height,
      deviceScaleFactor: capture.scale,
      mobile: capture.mobile,
      screenWidth: capture.width,
      screenHeight: capture.height,
    });
    await cdp.command('Page.navigate', { url: `${targetUrl}?storeCapture=${Date.now()}` });
    await delay(4500);

    if (capture.interact) {
      await cdp.command('Runtime.evaluate', {
        expression: `(() => {
          const elements = [...document.querySelectorAll('button, [role="button"]')];
          const submit = elements.find((element) => element.textContent?.includes('Entrar no Helpdesk'));
          if (!submit) throw new Error('Login button not found');
          submit.click();
        })()`,
      });
      await delay(1000);
    }

    const screenshot = await cdp.command('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: false,
    });
    writeFileSync(join(outputDirectory, capture.file), Buffer.from(screenshot.data, 'base64'));
  }
} finally {
  try {
    if (cdp) await cdp.command('Browser.close');
  } catch {
    // The browser can close the CDP connection before replying.
  }
  cdp?.close();
  browser.kill();
}

console.log(`Captured ${captures.length} screenshots in ${outputDirectory}`);
