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
  await page.getByRole('button', { name: '提交设计修改意图' }).click()

  const targets = page.locator('.proposal-card .operation-list code')
  await expect(targets).toHaveText(['node_hero', 'node_hero_title'])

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
