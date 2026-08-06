import { expect, test } from '@playwright/test'

test.afterEach(async ({ request }) => {
  await request.post('api/reset')
})

test('shows only the minimal brand, canvas, desktop preview, and agent terminal', async ({ page }) => {
  await page.goto('./')

  await expect(page.locator('.brand-logo img')).toHaveAttribute('src', /logo-640_640/)
  await expect(page.getByLabel('Design canvas')).toBeVisible()
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /logo-favicon\.png/)
  await expect(page.getByRole('region', { name: 'Agent terminal', exact: true })).toBeVisible()
  await expect(page.locator('iframe[data-preview-frame="desktop"]')).toHaveCount(1)
  await expect(page.locator('iframe[data-preview-frame="mobile"]')).toHaveCount(0)

  for (const selector of ['.topbar', '.left-sidebar', '.right-sidebar', '.canvas-tools', '.viewport-legend']) {
    await expect(page.locator(selector)).toHaveCount(0)
  }

  const text = await page.locator('body').innerText()
  expect(text).not.toContain('Stable mapping')
  expect(text).not.toContain('UIDR nodes connected')
  expect(text).not.toContain('UIDR synced')
  expect(text).not.toContain('Phase 1')
  expect(text).not.toContain('M0')
  expect(text).not.toContain('Vite preview')
})

test('renders a square white terminal with a natural-language conversation', async ({ page }) => {
  await page.goto('./')

  const terminal = page.getByRole('region', { name: 'Agent terminal', exact: true })
  const bounds = await terminal.boundingBox()
  expect(bounds?.width).toBe(380)
  expect(bounds?.height).toBe(380)
  await expect(terminal).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(terminal).toHaveCSS('border-top-color', 'rgb(17, 17, 17)')
  await expect(page.getByText('What would you like to change on the page?')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Message the agent' })).toBeEnabled()
})

test('moves, minimizes, restores, and persists the terminal window', async ({ page }) => {
  await page.goto('./')

  const terminal = page.getByRole('region', { name: 'Agent terminal', exact: true })
  const titlebar = page.locator('.terminal-titlebar')
  const before = await terminal.boundingBox()
  if (!before) throw new Error('Terminal bounds were unavailable')

  await titlebar.hover({ position: { x: 120, y: 20 } })
  await page.mouse.down()
  await page.mouse.move(before.x - 90, before.y - 70, { steps: 6 })
  await page.mouse.up()

  const moved = await terminal.boundingBox()
  expect(moved?.x).not.toBe(before.x)
  expect(moved?.y).not.toBe(before.y)

  const minimizeButton = page.getByRole('button', { name: 'Minimize agent terminal' })
  const minimizeBounds = await minimizeButton.boundingBox()
  await page.getByRole('button', { name: 'Minimize agent terminal' }).click()
  await expect(terminal).toHaveCount(0)
  const launcher = page.getByRole('button', { name: 'Restore agent terminal' })
  await expect(launcher).toBeVisible()
  const launcherBounds = await launcher.boundingBox()
  const launcherRight = (launcherBounds?.x ?? 0) + (launcherBounds?.width ?? 0)
  const minimizeRight = (minimizeBounds?.x ?? 0) + (minimizeBounds?.width ?? 0)
  expect(Math.abs(launcherRight - minimizeRight)).toBeLessThanOrEqual(1)
  expect(launcherBounds?.y).toBeCloseTo(moved?.y ?? 0, 0)

  await page.reload()
  await expect(page.getByRole('button', { name: 'Restore agent terminal' })).toBeVisible()
  await page.getByRole('button', { name: 'Restore agent terminal' }).click()

  const restored = await page.getByRole('region', { name: 'Agent terminal', exact: true }).boundingBox()
  expect(restored?.x).toBeCloseTo(moved?.x ?? 0, 0)
  expect(restored?.y).toBeCloseTo(moved?.y ?? 0, 0)
})

test('supports trackpad pan, pinch zoom, pointer pan, and preview selection', async ({ page }) => {
  await page.goto('./')

  const canvas = page.getByLabel('Design canvas')
  const frame = page.locator('.desktop-page-frame')
  const initialScale = await canvas.getAttribute('data-scale')
  const initialScaleValue = Number(initialScale)
  const beforeTrackpadPan = await frame.boundingBox()
  const initialUrl = page.url()

  await expect(canvas).toHaveCSS('overscroll-behavior', 'none')

  await canvas.hover({ position: { x: 80, y: 430 } })
  await page.mouse.wheel(55, 70)
  await expect.poll(async () => (await frame.boundingBox())?.x).not.toBe(beforeTrackpadPan?.x)
  await expect.poll(async () => (await frame.boundingBox())?.y).not.toBe(beforeTrackpadPan?.y)
  await expect(canvas).toHaveAttribute('data-scale', initialScale ?? '')
  expect(page.url()).toBe(initialUrl)

  const wheelWasCanceled = await canvas.evaluate(
    (element) =>
      new Promise<boolean>((resolve) => {
        element.addEventListener('wheel', (event) => resolve(event.defaultPrevented), {
          once: true,
        })
        element.dispatchEvent(
          new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: 80 }),
        )
      }),
  )
  expect(wheelWasCanceled).toBe(true)

  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -120)
  await page.keyboard.up('Control')
  await expect(canvas).not.toHaveAttribute('data-scale', initialScale ?? '')
  const scaleAfterCanvasPinch = Number(await canvas.getAttribute('data-scale'))
  expect(scaleAfterCanvasPinch).toBeGreaterThan(initialScaleValue * 1.3)

  const desktop = page.frameLocator('iframe[data-preview-frame="desktop"]')
  const beforePreviewPan = await frame.boundingBox()
  await desktop.locator('[data-uidr="page_root"]').hover()
  await page.mouse.wheel(-45, 60)
  await expect.poll(async () => (await frame.boundingBox())?.x).not.toBe(beforePreviewPan?.x)
  await expect.poll(async () => (await frame.boundingBox())?.y).not.toBe(beforePreviewPan?.y)

  const scaleBeforePreviewPinch = await canvas.getAttribute('data-scale')
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, 100)
  await page.keyboard.up('Control')
  await expect(canvas).not.toHaveAttribute('data-scale', scaleBeforePreviewPinch ?? '')
  const scaleAfterPreviewPinch = Number(await canvas.getAttribute('data-scale'))
  expect(scaleAfterPreviewPinch).toBeLessThan(Number(scaleBeforePreviewPinch) * 0.8)

  const beforePan = await frame.boundingBox()
  await canvas.hover({ position: { x: 70, y: 360 } })
  await page.mouse.down()
  await page.mouse.move(120, 410, { steps: 5 })
  await page.mouse.up()
  const afterPan = await frame.boundingBox()
  expect(afterPan?.x).not.toBe(beforePan?.x)
  expect(afterPan?.y).not.toBe(beforePan?.y)

  await desktop.locator('[data-uidr="page_root"]').click()
  await expect(desktop.locator('[data-uidr="page_root"]')).toHaveAttribute(
    'data-preview-selected',
    'true',
  )
})

test('generates a complete website, supports a second edit, and restores the session', async ({ page }) => {
  await page.goto('./')

  const input = page.getByRole('textbox', { name: 'Message the agent' })
  const artboard = page.locator('.desktop-page-frame')
  const blankDesktop = page.frameLocator('iframe[data-preview-frame="desktop"]')
  await expect(artboard).toHaveAttribute('data-page-height', '760')
  await expect(blankDesktop.locator('[data-uidr="page_root"]')).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  await expect(blankDesktop.locator('body')).not.toContainText('Morrow')

  await input.fill('Create an architecture studio website')
  await page.getByRole('button', { name: 'Send message' }).click()

  await expect(
    page.getByText('Created a complete desktop website from your description.'),
  ).toBeVisible()
  const desktop = page.frameLocator('iframe[data-preview-frame="desktop"]')
  await expect(desktop.getByRole('link', { name: 'FORM / FIELD', exact: true })).toBeVisible()
  await expect(desktop.getByText('Spaces shaped around how life actually unfolds.')).toBeVisible()
  await expect.poll(async () => Number(await artboard.getAttribute('data-page-height'))).toBeGreaterThan(760)
  const longPageMetrics = await desktop.locator('[data-uidr="page_root"]').evaluate((element) => ({
    contentHeight: Math.ceil(element.getBoundingClientRect().height),
    viewportHeight: window.innerHeight,
  }))
  expect(longPageMetrics.viewportHeight).toBe(longPageMetrics.contentHeight)

  await input.fill('Change the headline to "Coffee worth lingering over."')
  await page.getByRole('button', { name: 'Send message' }).click()

  await expect(page.getByText('Changed the main headline to “Coffee worth lingering over.”')).toBeVisible()
  await expect(desktop.getByText('Coffee worth lingering over.')).toBeVisible()

  const metrics = await desktop.locator('html').evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }))
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)

  await page.reload()
  await expect(page.getByText('Created a complete desktop website from your description.')).toBeVisible()
  await expect(page.getByText('Changed the main headline to “Coffee worth lingering over.”')).toBeVisible()
  await expect(
    page.frameLocator('iframe[data-preview-frame="desktop"]').getByText('Coffee worth lingering over.'),
  ).toBeVisible()
})

test('exports source and clears the canvas through slash commands', async ({ page }) => {
  await page.goto('./')

  const input = page.getByRole('textbox', { name: 'Message the agent' })
  const send = page.getByRole('button', { name: 'Send message' })
  const desktop = page.frameLocator('iframe[data-preview-frame="desktop"]')
  const artboard = page.locator('.desktop-page-frame')

  await input.fill('Create an architecture studio website')
  await send.click()
  await expect(desktop.getByText('Spaces shaped around how life actually unfolds.')).toBeVisible()

  const downloadPromise = page.waitForEvent('download')
  await input.fill('/export')
  await send.click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('form-field-architecture-source.zip')
  const downloadStream = await download.createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of downloadStream) chunks.push(Buffer.from(chunk))
  expect(Buffer.concat(chunks).length).toBeGreaterThan(1_000)
  await expect(page.getByText('Exported the current website source.')).toBeVisible()

  await input.fill('/clear')
  await send.click()
  await expect(page.getByText(/Type \/clear confirm to continue/iu)).toBeVisible()
  await expect(desktop.getByText('Spaces shaped around how life actually unfolds.')).toBeVisible()

  await input.fill('/clear confirm')
  await send.click()
  await expect(page.getByText('Cleared the canvas. Say “undo” to restore the previous website.')).toBeVisible()
  await expect(desktop.locator('[data-uidr="page_root"]')).toHaveAttribute('aria-hidden', 'true')
  await expect(artboard).toHaveAttribute('data-page-height', '760')

  await page.reload()
  await expect(desktop.locator('[data-uidr="page_root"]')).toHaveAttribute('aria-hidden', 'true')

  await input.fill('undo')
  await send.click()
  await expect(page.getByText('Restored the previous version.')).toBeVisible()
  await expect(desktop.getByText('Spaces shaped around how life actually unfolds.')).toBeVisible()
})

test('keeps the desktop preview free of horizontal overflow', async ({ page }) => {
  await page.goto('./')

  const metrics = await page
    .frameLocator('iframe[data-preview-frame="desktop"]')
    .locator('html')
    .evaluate((element) => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth }))
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
})

test('shows an in-terminal offline state without technical API language', async ({ page }) => {
  await page.route('**/api/sessions', (route) => route.abort())
  await page.goto('./')

  await expect(page.getByText("I can't reach the workspace right now. Please try again shortly.")).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Message the agent' })).toBeDisabled()
  await expect(page.locator('.toast')).toHaveCount(0)
  expect(await page.locator('body').innerText()).not.toContain('API')
})

test('applies a source-local text transaction and updates the current revision', async ({ page, request }) => {
  const uidrResponse = await request.get('api/uidr')
  const before = (await uidrResponse.json()) as { uidr: { revision: string } }

  const patchResponse = await request.post('api/patch', {
    data: {
      id: 'tx_e2e_copy',
      baseVersion: before.uidr.revision,
      scope: ['node_hero'],
      operations: [
        {
          id: 'op_copy',
          op: 'set_text',
          target: 'node_hero_body',
          value: 'Bright coffee for deliberate mornings.',
        },
      ],
    },
  })

  expect(patchResponse.ok()).toBeTruthy()
  const result = (await patchResponse.json()) as {
    uidr: { revision: string; nodes: Record<string, { content?: { text?: string } }> }
    changes: unknown[]
  }
  expect(result.uidr.revision).not.toBe(before.uidr.revision)
  expect(result.uidr.nodes.node_hero_body.content?.text).toBe('Bright coffee for deliberate mornings.')
  expect(result.changes).toHaveLength(1)

  await page.goto('./preview.html?frameId=desktop&breakpoint=desktop')
  await expect(page.getByText('Bright coffee for deliberate mornings.')).toBeVisible()
})

test('captures the accepted phase-one desktop interface', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  await page.screenshot({ path: 'test-results/phase-one-accepted.png', fullPage: true })
})
