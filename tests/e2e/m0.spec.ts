import { expect, test } from '@playwright/test'

test.afterEach(async ({ request }) => {
  await request.post('api/reset')
})

test('embeds live desktop and mobile Vite previews', async ({ page }) => {
  await page.goto('./')

  const desktopFrame = page.locator('iframe[data-preview-frame="desktop"]')
  const mobileFrame = page.locator('iframe[data-preview-frame="mobile"]')
  await expect(desktopFrame).toHaveCount(1)
  await expect(mobileFrame).toHaveCount(1)

  const desktop = page.frameLocator('iframe[data-preview-frame="desktop"]')
  const mobile = page.frameLocator('iframe[data-preview-frame="mobile"]')
  await expect(desktop.locator('[data-uidr="node_hero"]')).toBeVisible()
  await expect(mobile.locator('[data-uidr="node_hero"]')).toBeVisible()
})

test('maps a rendered DOM selection back to its stable UIDR id', async ({ page }) => {
  await page.goto('./')
  const desktop = page.frameLocator('iframe[data-preview-frame="desktop"]')

  await desktop.locator('[data-uidr="node_hero_body"]').click()

  await expect(page.getByText('node_hero_body', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Inspect', exact: true }).click()
  await expect(page.getByText('Canvas mapping')).toBeVisible()
  await expect(page.locator('.mapping-code')).toContainText('node_hero_body')
})

test('keeps the default hero proposal inside scope after selecting body copy', async ({ page }) => {
  await page.goto('./')
  const desktop = page.frameLocator('iframe[data-preview-frame="desktop"]')

  await desktop.locator('[data-uidr="node_hero_body"]').click()
  await expect(page.getByText('node_hero_body', { exact: true }).first()).toBeVisible()
  await page
    .getByRole('textbox', { name: 'Design intent', exact: true })
    .fill('Too crowded — give the title more breathing room')
  await page.getByRole('button', { name: 'Submit design intent' }).click()

  const targets = page.locator('.proposal-card .operation-list .operation-target')
  await expect(targets).toHaveCount(2)
  await expect(targets.nth(0)).toHaveAttribute('data-target', 'node_hero')
  await expect(targets.nth(1)).toHaveAttribute('data-target', 'node_hero_title')

  await targets.nth(1).hover()
  await expect(desktop.locator('[data-uidr="node_hero_title"]')).toHaveAttribute(
    'data-preview-hover',
    'true',
  )
  await page.locator('.proposal-card h3').first().hover()
  await expect(desktop.locator('[data-uidr="node_hero_title"]')).not.toHaveAttribute(
    'data-preview-hover',
    'true',
  )

  await page.getByRole('button', { name: 'Apply selected' }).click()
  await expect(page.locator('.proposal-status')).toHaveText('applied')
})

test('keeps both breakpoints free of horizontal overflow', async ({ page }) => {
  await page.goto('./')

  for (const frameId of ['desktop', 'mobile'] as const) {
    const frame = page.frameLocator(`iframe[data-preview-frame="${frameId}"]`)
    const metrics = await frame.locator('html').evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }))
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
  }
})

test('applies a source-local text transaction and updates UIDR revision', async ({ page, request }) => {
  const uidrResponse = await request.get('api/uidr')
  const before = (await uidrResponse.json()) as {
    uidr: { revision: string }
  }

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
  expect(result.uidr.nodes.node_hero_body.content?.text).toBe(
    'Bright coffee for deliberate mornings.',
  )
  expect(result.changes).toHaveLength(1)

  await page.goto('./')
  const desktop = page.frameLocator('iframe[data-preview-frame="desktop"]')
  await expect(desktop.getByText('Bright coffee for deliberate mornings.')).toBeVisible()
})

test('validates the refined GUI interactions and visual states', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByText('UIDR synced')).toBeVisible()

  const studioText = await page.locator('body').innerText()
  expect(studioText).not.toMatch(/[\u3400-\u9fff]/u)
  for (const frameId of ['desktop', 'mobile'] as const) {
    const previewText = await page
      .frameLocator(`iframe[data-preview-frame="${frameId}"]`)
      .locator('body')
      .innerText()
    expect(previewText).not.toMatch(/[\u3400-\u9fff]/u)
  }

  const zoomValue = page.locator('.zoom-value')
  const initialZoom = await zoomValue.textContent()
  await page.locator('.canvas-stage').hover({ position: { x: 500, y: 300 } })
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -500)
  await page.keyboard.up('Control')
  await expect(zoomValue).not.toHaveText(initialZoom ?? '')

  const layerRows = page.locator('.layer-row')
  const expandedLayerCount = await layerRows.count()
  const rootToggle = page.locator('.layer-toggle').first()
  await rootToggle.click()
  await expect(rootToggle).toHaveAttribute('aria-expanded', 'false')
  expect(await layerRows.count()).toBeLessThan(expandedLayerCount)
  await rootToggle.click()
  await expect(layerRows).toHaveCount(expandedLayerCount)

  const search = page.getByRole('textbox', { name: 'Search layers' })
  await search.fill('node_hero_title')
  await expect(layerRows).toHaveCount(1)
  await expect(page.locator('.layer-select')).toContainText('heading')
  const desktop = page.frameLocator('iframe[data-preview-frame="desktop"]')
  await page.locator('.layer-select').hover()
  await expect(desktop.locator('[data-uidr="node_hero_title"]')).toHaveAttribute(
    'data-preview-hover',
    'true',
  )
  await page.getByRole('button', { name: 'Clear layer search' }).click()
  await expect(search).toHaveValue('')

  const intent = page.getByRole('textbox', { name: 'Design intent', exact: true })
  const submit = page.getByRole('button', { name: 'Submit design intent' })

  await intent.fill('Too crowded — give the title more breathing room')
  await submit.click()
  let targets = page.locator('.proposal-card .operation-target')
  await expect(targets).toHaveCount(2)
  await expect(targets.nth(0)).toHaveText('hero')
  await expect(targets.nth(1)).toHaveText('heading')

  await intent.fill('Make the hero feel fresh and sage green')
  await submit.click()
  targets = page.locator('.proposal-card .operation-target')
  await expect(targets).toHaveCount(1)
  await expect(targets).toHaveAttribute('data-target', 'node_hero_visual')
  await expect(targets).toHaveText('image')

  await intent.fill('Change the headline to "Coffee worth lingering over."')
  await submit.click()
  targets = page.locator('.proposal-card .operation-target')
  await expect(targets).toHaveCount(1)
  await expect(targets).toHaveAttribute('data-target', 'node_hero_title')
  await expect(targets).toHaveText('heading')

  await page.getByRole('button', { name: 'Apply selected' }).click()
  await expect(page.locator('.proposal-status')).toHaveText('applied')
  await expect(page.locator('.toast--success')).toBeVisible()
  await expect(page.locator('.toast--success')).toHaveCSS('border-left-color', 'rgb(53, 131, 109)')

  await page.getByRole('tab', { name: 'History' }).click()
  const pendingRollback = page.locator('.history-item').nth(1)
  await expect(pendingRollback).toBeDisabled()
  await expect(pendingRollback).toHaveAttribute('title', 'Version rollback coming in M1')
  await expect(pendingRollback).toHaveCSS('opacity', '0.55')

  await page.getByRole('button', { name: 'Sticky note (M2)' }).click()
  await page.waitForTimeout(2000)
  await page.getByRole('button', { name: 'Arrow (M2)' }).click()
  await page.waitForTimeout(1400)
  await expect(page.locator('.toast--info')).toBeVisible()

  await page.route('**/api/export', (route) => route.abort())
  await page.getByRole('button', { name: 'Export source' }).click()
  const errorToast = page.locator('.toast--error')
  await expect(errorToast).toBeVisible()
  await expect(errorToast).toHaveCSS('border-left-color', 'rgb(179, 64, 42)')

  await page.getByRole('tab', { name: 'Layers' }).click()
  await page.screenshot({ path: 'test-results/gui-refinement.png', fullPage: true })
})

test('disables the composer and shows an offline state when the API is unavailable', async ({ page }) => {
  await page.route('**/api/uidr', (route) => route.abort())
  await page.goto('./')

  await expect(page.getByText('Dev API offline — start Vite to enable editing')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Design intent', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Submit design intent' })).toBeDisabled()
  const errorToast = page.locator('.toast--error')
  await expect(errorToast).toBeVisible()
  await expect(errorToast).toHaveCSS('border-left-color', 'rgb(179, 64, 42)')
})
