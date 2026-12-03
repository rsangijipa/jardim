"""Verify the production garden in Chrome. Requires Python Playwright.

  python tools/verify-garden.py
  python tools/verify-garden.py --captures
  python tools/verify-garden.py --navigation-only
"""
import argparse
import functools
import html
import http.server
import json
from pathlib import Path
import re
import threading
import time
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
CATALOG = dict(re.findall(r"id: '([^']+)'.*?entryUrl: '([^']+)'",
                          (ROOT / 'src/scene/ComponentRegistry.ts').read_text(encoding='utf-8'), re.S))


class GardenHTTP(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        request = urlsplit(self.path)
        if request.path != '/__garden_verify':
            return super().do_GET()
        study = parse_qs(request.query).get('study', [''])[0]
        if study not in CATALOG:
            self.send_error(404)
            return
        query = {'gardenTime': 'manha'}
        if study == 'lago':
            query.update(gardenView='9.24,6.57,13.35,0,0.2,0', gardenLight='garden')
        if study == 'pinha':
            query['forceGL'] = '1'
        if study == 'cogumelo':
            query['webgl'] = '1'
        src = html.escape(CATALOG[study] + '?' + urlencode(query), quote=True)
        content = (
            '<!doctype html><meta charset="utf-8">'
            '<style>html,body,iframe{width:100%;height:100%;border:0;margin:0;display:block}</style>'
            '<script>addEventListener("message",e=>{'
            'if(e.origin===location.origin&&e.source===document.querySelector("iframe")?.contentWindow'
            '&&e.data?.type==="jardim:portal-ready") window.readyAt=performance.now()'
            '})</script>'
            f'<iframe title="Estudo" src="{src}"></iframe>'
        ).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(content)


class GardenServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, address):
        # Navigating away from a preload can disconnect while the response is in flight.
        pass


def diagnostics(page, origin):
    errors = []
    page.on('pageerror', lambda err: errors.append(err.message[:250]))
    page.on('console', lambda msg: errors.append(msg.text[:250])
            if any(term in msg.text.lower() for term in ('shader error', 'validate_status', 'nan values')) else None)
    page.on('response', lambda response: errors.append(f'{response.status} {urlsplit(response.url).path}')
            if response.status >= 400 and response.url.startswith(origin) and 'favicon' not in response.url else None)
    return errors


def capture(page, study):
    from PIL import Image
    from io import BytesIO
    frame = page.frames[1]
    frame.add_style_tag(content='body * { visibility:hidden !important } canvas { visibility:visible !important }')
    image = Image.open(BytesIO(page.screenshot(animations='disabled', timeout=30000))).convert('RGB')
    folder = ROOT / 'public' / 'estudos' / study
    folder.mkdir(parents=True, exist_ok=True)
    image.save(folder / 'cena.png', optimize=True)
    image.thumbnail((440, 330))
    image.save(folder / 'previa.webp', quality=82, method=6)


def study_check(browser, origin, study, captures):
    page = browser.new_page(viewport={'width': 1024 if captures else 800, 'height': 768 if captures else 540})
    errors = diagnostics(page, origin)
    start = time.perf_counter()
    try:
        page.goto(origin + '/__garden_verify?' + urlencode({'study': study}), wait_until='commit', timeout=30000)
        page.wait_for_function('Number.isFinite(window.readyAt)', timeout=30000)
        result = {
            'id': study,
            'ready_ms': round(page.evaluate('window.readyAt')),
            'elapsed_ms': round((time.perf_counter() - start) * 1000),
            'errors': errors,
        }
        if captures and not errors:
            capture(page, study)
        return result
    except Exception as err:
        return {'id': study, 'ready_ms': None, 'errors': errors + [str(err).splitlines()[0]]}
    finally:
        page.close()


def navigation_check(browser, origin):
    page = browser.new_page(viewport={'width': 1000, 'height': 680})
    errors = diagnostics(page, origin)
    page.goto((DIST / 'index.html').as_uri(), wait_until='domcontentloaded')
    assert page.get_by_text('Abra o jardim com o servidor local').is_visible()
    page.goto(origin, wait_until='domcontentloaded')
    page.wait_for_function("window.__JARDIM__ && document.querySelector('#garden-loader').classList.contains('hidden')", timeout=30000)
    original = page.evaluate('window.__JARDIM__.getCameraPosition()')
    # Editing and browser shortcuts must not move the camera or hide the HUD.
    page.evaluate('''() => {
      const editor = document.createElement('textarea');
      editor.id = 'keyboard-regression';
      document.body.append(editor);
      editor.focus();
    }''')
    page.keyboard.type('here was a garden')
    assert not page.locator('#hud').evaluate("el => el.classList.contains('zen')")
    assert not page.evaluate('window.__JARDIM__.isPortalOpen()')
    assert page.evaluate('window.__JARDIM__.getCameraPosition()') == original
    page.locator('#keyboard-regression').evaluate('el => el.remove()')
    page.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', {key: 'h', code: 'KeyH', ctrlKey: true}))")
    assert not page.locator('#hud').evaluate("el => el.classList.contains('zen')")
    page.locator('#garden-canvas').evaluate("el => { el.tabIndex = 0; el.focus(); }")
    page.keyboard.down('w')
    try:
        page.wait_for_function('(start) => window.__JARDIM__.getCameraPosition()[2] < start - 1.85',
                               arg=original[2], timeout=18000)
    finally:
        page.keyboard.up('w')
    try:
        page.wait_for_function("Boolean(window.__JARDIM__.getPortalStats().preloaded)", timeout=30000)
    except Exception as err:
        state = page.evaluate('''() => ({
          position: window.__JARDIM__.getCameraPosition(),
          portal: window.__JARDIM__.getPortalStats(),
          frames: [...document.querySelectorAll('iframe')].map(f => ({
            url: f.src, ready: f.contentDocument?.documentElement.dataset.gardenRendererReady
          }))
        })''')
        raise AssertionError(f'Preload: {state}, browser errors: {errors}') from err
    before = page.evaluate('window.__JARDIM__.getCameraPosition()')
    target = page.evaluate('window.__JARDIM__.getPortalStats().preloaded')
    page.keyboard.press('e')
    page.wait_for_function('(id) => window.__JARDIM__.getPortalStats().displayed === id', arg=target, timeout=30000)
    stats = page.evaluate('window.__JARDIM__.getPortalStats()')
    assert stats['lastHandoff']['warm'], stats
    assert stats['live'] <= 2, stats
    current = page.frame_locator('#portal-iframe')
    current.locator('.garden-study-neighbors [data-direction=next]').click(timeout=15000)
    page.wait_for_function('(id) => {const s=window.__JARDIM__.getPortalStats();return s.displayed && s.displayed!==id}',
                           arg=target, timeout=30000)
    assert page.evaluate('window.__JARDIM__.getPortalStats().live') <= 2
    page.locator('#portal-back-btn').click()
    page.wait_for_function('!window.__JARDIM__.isPortalOpen()')
    after = page.evaluate('window.__JARDIM__.getCameraPosition()')
    assert abs(before[0] - after[0]) < 0.01 and abs(before[2] - after[2]) < 0.01
    assert not errors, errors
    page.close()
    return stats['lastHandoff']


def mobile_check(browser, origin):
    context = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True,
                                  is_mobile=True, device_scale_factor=2)
    page = context.new_page()
    page.goto(origin, wait_until='domcontentloaded')
    page.wait_for_function("window.__JARDIM__ && document.querySelector('#garden-loader').classList.contains('hidden')", timeout=30000)
    stick = page.locator('.garden-joystick')
    box = stick.bounding_box()
    assert box, 'Joystick is not visible on touch devices'
    x = box['x'] + box['width'] / 2
    y = box['y'] + box['height'] / 2
    original = page.evaluate('window.__JARDIM__.getCameraPosition()')
    cdp = context.new_cdp_session(page)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    try:
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y - 32}]})
        page.wait_for_function('(z) => window.__JARDIM__.getCameraPosition()[2] < z - 0.25', arg=original[2], timeout=15000)
    finally:
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        context.close()
    return {'viewport': '390x844', 'touchJoystick': True}


def performance_sample(browser, origin):
    page = browser.new_page(viewport={'width': 1366, 'height': 768})
    page.goto(origin, wait_until='domcontentloaded')
    page.wait_for_function("window.__JARDIM__ && document.querySelector('#garden-loader').classList.contains('hidden')", timeout=30000)
    try:
        return page.evaluate('''() => new Promise(resolve => {
          const samples = [];
          let first, previous;
          function step(now) {
            if (first === undefined) first = now;
            if (previous !== undefined) samples.push(now - previous);
            previous = now;
            if (now - first < 5000) return requestAnimationFrame(step);
            samples.sort((a,b) => a-b);
            const percentile = q => Math.round(samples[Math.min(samples.length-1, Math.floor(samples.length*q))]*10)/10;
            resolve({
              durationMs: Math.round(now-first),
              fps: Math.round(samples.length/(now-first)*10000)/10,
              medianMs: percentile(.50),
              p95Ms: percentile(.95),
              viewport: '1366x768'
            });
          }
          requestAnimationFrame(step);
        })''')
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--captures', action='store_true')
    parser.add_argument('--navigation-only', action='store_true')
    parser.add_argument('--studies-only', action='store_true')
    parser.add_argument('--id', action='append', choices=CATALOG)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--native-gpu', action='store_true', help='Use Chrome graphics defaults instead of SwiftShader.')
    parser.add_argument('--sample-fps', action='store_true', help='Sample five seconds of the stationary garden.')
    options = parser.parse_args()
    if not (DIST / 'index.html').exists():
        parser.error('Execute npm run build antes da verificação.')
    server = GardenServer(('127.0.0.1', 0), functools.partial(GardenHTTP, directory=DIST))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as playwright:
        flags = ['--no-proxy-server', '--disable-crashpad-for-testing']
        if not options.native_gpu:
            flags.extend(['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        browser = playwright.chromium.launch(channel='chrome', args=flags)
        report = {'browser': browser.version, 'graphics': 'chrome-default' if options.native_gpu else 'SwiftShader', 'studies': []}
        if not options.navigation_only:
            for study in options.id or CATALOG:
                result = study_check(browser, origin, study, options.captures)
                report['studies'].append(result)
                print(json.dumps(result, ensure_ascii=True), flush=True)
        if not options.studies_only:
            report['preloadNavigation'] = navigation_check(browser, origin)
            print(json.dumps(report['preloadNavigation']), flush=True)
            report['mobile'] = mobile_check(browser, origin)
            print(json.dumps(report['mobile']), flush=True)
        if options.sample_fps:
            report['stationaryGarden'] = performance_sample(browser, origin)
            print(json.dumps(report['stationaryGarden']), flush=True)
        browser.close()
    if options.output:
        options.output.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    failures = [row['id'] for row in report['studies'] if row['ready_ms'] is None or row['errors']]
    print(f"{len(report['studies']) - len(failures)}/{len(report['studies'])} estudos OK", flush=True)
    if failures:
        raise SystemExit('Falhas: ' + ', '.join(failures))


if __name__ == '__main__':
    main()
