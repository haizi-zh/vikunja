import {test, expect} from '../../support/fixtures'
import {TaskFactory} from '../../factories/task'
import {apiV1Url} from '../../support/apiUrl'
import {createProjects} from '../project/prepareProjects'

import type {APIRequestContext, Page} from '@playwright/test'

async function seedTasks() {
	await createProjects(1)
	return TaskFactory.create(3, {
		id: '{increment}',
		project_id: 1,
		title: (i: number) => `Inspected task ${i}`,
	})
}

async function storedTask(apiContext: APIRequestContext, userToken: string, id: number) {
	const response = await apiContext.get(`${apiV1Url()}/tasks/${id}`, {
		headers: {Authorization: `Bearer ${userToken}`},
	})
	return response.json()
}

const panel = (page: Page) => page.locator('.task-inspector')
const row = (page: Page, title: string) => page.locator('.list-view .single-task').filter({hasText: title})
const panelTitle = (page: Page) => panel(page).locator('h1.title')

test.describe('Task inspector', () => {
	test('Edits a task beside the list and keeps the list up to date', async ({authenticatedPage: page, apiContext, userToken}) => {
		const [first] = await seedTasks()
		await page.goto('/projects/1/1')

		await row(page, first.title).click()
		await expect(page).toHaveURL(/\/projects\/1\/1\?task=1/)
		await expect(panelTitle(page)).toHaveText(first.title)

		await panelTitle(page).fill('Renamed in the inspector')
		await panelTitle(page).press('Enter')
		await expect(row(page, 'Renamed in the inspector')).toBeVisible()
		await expect.poll(async () => (await storedTask(apiContext, userToken, first.id)).title)
			.toBe('Renamed in the inspector')

		await page.reload()
		await expect(panelTitle(page)).toHaveText('Renamed in the inspector')
	})

	test('Saves a description when switching to another task', async ({authenticatedPage: page, apiContext, userToken}) => {
		const [first, second] = await seedTasks()
		await page.goto('/projects/1/1')

		await row(page, first.title).click()
		const editor = panel(page).locator('.tiptap__task-description [contenteditable="true"]')
		await editor.click()
		await editor.pressSequentially('Typed right before switching')
		await row(page, second.title).click()

		await expect(panelTitle(page)).toHaveText(second.title)
		await expect.poll(async () => (await storedTask(apiContext, userToken, first.id)).description)
			.toContain('Typed right before switching')
		expect((await storedTask(apiContext, userToken, second.id)).description).toBe('')
	})

	test('Closes with one step back after switching tasks, and with Escape', async ({authenticatedPage: page}) => {
		const [first, second] = await seedTasks()
		await page.goto('/projects/1/1')

		await row(page, first.title).click()
		await expect(panelTitle(page)).toHaveText(first.title)
		await row(page, second.title).click()
		await expect(panelTitle(page)).toHaveText(second.title)
		await page.goBack()
		await expect(panel(page)).toHaveCount(0)
		await expect(page).toHaveURL(/\/projects\/1\/1$/)

		await row(page, first.title).click()
		await expect(panelTitle(page)).toHaveText(first.title)
		await page.keyboard.press('Escape')
		await expect(panel(page)).toHaveCount(0)
		await expect(row(page, first.title)).toBeFocused()
	})

	test('Follows J and K in the list', async ({authenticatedPage: page}) => {
		const [first] = await seedTasks()
		await page.goto('/projects/1/1')

		await row(page, first.title).click()
		await expect(panelTitle(page)).toHaveText(first.title)
		const rows = page.locator('.list-view .single-task .task-link')
		const titles = (await rows.allTextContents()).map(title => title.trim())
		const start = titles.indexOf(first.title)
		const [key, next] = start === 0 ? ['j', 1] : ['k', start - 1]
		await page.keyboard.press(key as string)

		await expect(panelTitle(page)).toHaveText(titles[next as number])
	})

	test('Stays on the list after deleting the inspected task', async ({authenticatedPage: page}) => {
		const [first, second] = await seedTasks()
		await page.goto('/projects/1/1')

		await row(page, first.title).click()
		await panel(page).getByRole('button', {name: 'Delete', exact: true}).click()

		await expect(panel(page)).toHaveCount(0)
		await expect(page).toHaveURL(/\/projects\/1\/1$/)
		await expect(row(page, first.title)).toHaveCount(0)
		await expect(row(page, second.title)).toBeVisible()
	})

	test('Opens from the table view', async ({authenticatedPage: page}) => {
		const [first] = await seedTasks()
		await page.goto('/projects/1/3')

		await page.locator('.project-table tbody').getByRole('link', {name: first.title, exact: true}).click()

		await expect(page).toHaveURL(/\/projects\/1\/3\?task=1/)
		await expect(panelTitle(page)).toHaveText(first.title)
		await panel(page).getByRole('button', {name: 'Close task detail'}).click()
		await expect(panel(page)).toHaveCount(0)
	})

	test('Covers the list on a phone and returns to it', async ({authenticatedPage: page, apiContext, userToken}) => {
		await page.setViewportSize({width: 390, height: 844})
		const [first] = await seedTasks()
		await page.goto('/projects/1/1')

		await row(page, first.title).locator('a.task-link').click()
		await expect(panelTitle(page)).toHaveText(first.title)
		expect((await panel(page).boundingBox())!.width).toBe(390)

		await panelTitle(page).fill('Renamed on a phone')
		await panelTitle(page).press('Enter')
		await expect.poll(async () => (await storedTask(apiContext, userToken, first.id)).title)
			.toBe('Renamed on a phone')
		await panel(page).getByRole('button', {name: 'Close task detail'}).click()

		await expect(panel(page)).toHaveCount(0)
		await expect(row(page, 'Renamed on a phone')).toBeVisible()
	})

	for (const [name, path] of [['Overview', '/'], ['Upcoming', '/tasks/by/upcoming']]) {
		test(`Opens beside the ${name} list`, async ({authenticatedPage: page, apiContext, userToken}) => {
			await createProjects(1)
			const [task] = await TaskFactory.create(1, {
				id: 1,
				project_id: 1,
				title: 'Due soon',
				due_date: new Date(Date.now() + 86_400_000).toISOString(),
			})
			let listRequests = 0
			page.on('request', request => {
				if (new URL(request.url()).pathname.endsWith('/api/v2/tasks')) listRequests++
			})
			await page.goto(path)
			const listed = page.locator('.tasks .single-task')

			await expect(listed).toHaveCount(1)
			const requestsBefore = listRequests
			await listed.locator('a.task-link').click()

			await expect(panelTitle(page)).toHaveText(task.title)
			await expect(page).toHaveURL(/\?task=1$/)
			// Opening must not reload the list beneath.
			expect(listRequests).toBe(requestsBefore)

			await panelTitle(page).fill('Renamed beside the list')
			await panelTitle(page).press('Enter')
			await expect(listed).toContainText('Renamed beside the list')
			await expect.poll(async () => (await storedTask(apiContext, userToken, task.id)).title)
				.toBe('Renamed beside the list')

			await panel(page).getByRole('button', {name: 'Close task detail'}).click()
			await expect(panel(page)).toHaveCount(0)
		})
	}
})
