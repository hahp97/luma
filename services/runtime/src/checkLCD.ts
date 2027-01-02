import { checkVideo } from './checkVideo'
import type { BrowserWindow } from 'electron'
import { setTimeout as wait } from 'node:timers/promises'
import fs from 'node:fs'
import path from 'node:path'
import { capture } from './checkEditor'

export async function checkLCD(
  lcd: BrowserWindow,
  editor: BrowserWindow,
  all: BrowserWindow[],
  dir: string,
) {
  const run = (w: BrowserWindow, js: string) => w.webContents.executeJavaScript(js)
  async function until(w: BrowserWindow, condition: string) {
    for (let i = 0; i < 60; i++) {
      if (await run(w, condition)) return
      await wait(80)
    }
    throw Error(
      'LCD check failed: ' + condition + ' ' + (await run(w, 'document.body.innerText.slice(0,300)')),
    )
  }
  async function click(w: BrowserWindow, selector: string) {
    const query = 'document.querySelector(' + JSON.stringify(selector) + ')'
    await until(w, query + ' && !' + query + '.disabled')
    await run(w, query + '.click()')
    await wait(120)
  }
  editor.setSize(1440, 860)
  await click(editor, '[data-language=vi]')
  await Promise.all(all.map((w) => until(w, "document.documentElement.lang==='en'")))
  await click(editor, 'nav button[title="Settings"]')
  await until(editor, "!!document.querySelector('[data-ws=name]')")
  await run(
    editor,
    `(()=>{const i=document.querySelector('[data-ws=name]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Smoke');i.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  )
  await click(editor, '[data-ws=save]')
  await until(editor, "!!document.querySelector('[data-ws=profile] option[value=Smoke]')")
  await capture(editor, dir, 'workspace')
  await click(editor, '[data-ws=apply]')
  await click(editor, '[data-ws=confirm]')
  await until(editor, "!document.querySelector('[data-ws=confirm]')")
  await run(editor, "window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
  await click(editor, 'nav button[title="LCD Studio"]')
  await until(editor, `document.querySelector('[data-lcd=import]')?.innerText.trim()==='Import'`)
  const sample = fs.readFileSync(path.resolve(__dirname, '../../../docs/Midnight.luma-lcd.json'), 'utf8')
  await run(
    editor,
    `(()=>{const input=document.querySelector('.lcd-json'),dt=new DataTransfer()
 dt.items.add(new File([${JSON.stringify(sample)}],'Midnight.luma-lcd.json',{type:'application/json'}))
 input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  )
  await until(editor, "document.querySelector('.lcd-name')?.value==='Midnight'")
  await click(editor, '[data-lcd=save]')
  await until(lcd, "document.querySelector('.lcd-profiles')?.options.length>=2")
  await capture(editor, dir, 'lcd-studio')
  const select = async (selector: string, value: string) => {
    await run(
      editor,
      `(()=>{const input=document.querySelector('${selector}');input.value='${value}';input.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    )
    await wait(100)
  }
  await click(editor, '[data-pane=advanced]')
  await click(editor, '.lcd-sync input')
  await select('[data-link=port]', '2')
  await select('[data-link=led]', '119')
  await until(lcd, "document.querySelector('[data-link=led]')?.value==='119'")
  await run(editor, "window.luma.send({op:'transport',action:'stop'})")
  await run(editor, "window.luma.send({op:'brightness',value:100})")
  await run(editor, "window.luma.send({op:'pixel',port:2,index:119,color:0x47acdd})")
  await until(lcd, "document.querySelector('.lcd-studio input[type=color]').value==='#47acdd'")
  await select('[data-link=profile]', 'Midnight')
  await until(
    lcd,
    "!!document.querySelector('[data-link=clear]') && !document.querySelector('.lcd-sync input').checked",
  )
  await click(editor, '[data-pane=layout]')
  await click(editor, '[data-lcd=rotate]')
  await until(lcd, "document.querySelector('.lcd-stage canvas').height===480")
  await click(editor, '[data-link=reload]')
  await until(lcd, "document.querySelector('.lcd-stage canvas').height===320")
  await click(editor, '[data-link=clear]')
  await until(lcd, "!document.querySelector('[data-link=clear]')")
  console.log('Scene link, profile restore and LED source address OK')
  await click(lcd, '[data-lcd=rotate]')
  await until(
    lcd,
    "document.querySelector('.lcd-studio canvas')?.width===320 && document.querySelector('.lcd-studio canvas').height===480",
  )
  for (const mode of ['clock', 'text', 'photo', 'dashboard']) {
    await click(lcd, '[data-lcd=' + mode + ']')
    await until(
      lcd,
      `document.querySelector('[data-lcd=${mode}]').getAttribute('aria-pressed')==='true'`,
    )
  }
  async function exportFile(button: string, name: string) {
    const file = path.join(dir, name)
    const download = new Promise<string>((resolve) => {
      lcd.webContents.session.once('will-download', (_, item) => {
        item.setSavePath(file)
        item.once('done', (_, state) => resolve(state))
      })
    })
    await click(lcd, '[data-lcd=' + button + ']')
    if ((await Promise.race([download, wait(5000)])) !== 'completed') throw Error('LCD snapshot failed')
    return fs.readFileSync(file)
  }
  const png = await exportFile('png', 'portrait.png')
  if (png.readUInt32BE(16) !== 320 || png.readUInt32BE(20) !== 480) throw Error('LCD PNG dimensions')
  const exported = JSON.parse((await exportFile('export', 'portrait.luma-lcd.json')).toString())
  if (!exported.profile.portrait || exported.profile.name !== 'Midnight')
    throw Error('LCD profile export failed')
  await click(editor, '[data-pane=widgets]')
  await click(editor, '[data-widget-add=text]')
  await until(lcd, "!!document.querySelector('[data-widget-index]')")
  await run(
    editor,
    `document.querySelector('[data-widget-index]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`,
  )
  await until(editor, "document.querySelector('[data-widget=x]').value==='51'")
  await click(editor, '[data-widget=delete]')
  await until(lcd, "!document.querySelector('[data-widget-index]')")
  console.log('Widget editing and workspace save / apply OK')
  await click(editor, '[data-pane=layout]')
  await checkVideo(lcd, editor, dir)
  editor.setSize(960, 690)
  await wait(200)
  await until(editor, 'document.documentElement.scrollWidth<=innerWidth')
  await capture(editor, dir, 'lcd-small')
  editor.setSize(1440, 860)
  await click(editor, '[data-lcd=wonder]')
  await until(lcd, "document.querySelector('.lcd-studio canvas')?.width===2400")
  await capture(editor, dir, 'wonder-vision')
  await click(editor, '[data-lcd=swap]')
  await until(lcd, "JSON.parse(localStorage.getItem('luma.lcd.draft.1')).swap")
  const wide = await exportFile('png', 'wonder.png')
  if (wide.readUInt32BE(16) !== 2400 || wide.readUInt32BE(20) !== 1080)
    throw Error('Wonder Vision dimensions')
  const dual = JSON.parse((await exportFile('export', 'wonder.luma-lcd.json')).toString()).profile
  if (!dual.swap || dual.layout !== 'dual' || dual.split !== 50) throw Error('Wonder Vision profile')
  await click(editor, 'nav button[title="Lighting"]')
  await until(editor, `!!document.querySelector('nav [title="Lighting"].here')`)
  fs.writeFileSync(
    path.join(dir, 'english-check.json'),
    JSON.stringify(await Promise.all(all.map((w) => run(w, 'document.body.innerText')))),
  )
  await click(editor, '[data-language=en]')
  await Promise.all(all.map((w) => until(w, "document.documentElement.lang==='vi'")))
  console.log('LCD profiles, PNG and language switching OK')
}
