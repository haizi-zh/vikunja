import {describe, it, expect, afterEach, vi} from 'vitest'
import {defineComponent, h} from 'vue'
import {enableAutoUnmount, flushPromises, mount} from '@vue/test-utils'
import {createMemoryHistory, createRouter} from 'vue-router'

import {isInspectorNavigation, openInInspector, provideTaskInspector, type TaskInspector} from './useTaskInspector'

enableAutoUnmount(afterEach)

async function setup(start = '/projects/1/1?filter=done') {
	const router = createRouter({
		history: createMemoryHistory(),
		routes: [
			{path: '/projects/:projectId/:viewId', name: 'project.view', component: {render: () => null}},
			{path: '/tasks/:id', name: 'task.detail', component: {render: () => null}},
		],
	})
	await router.push(start)
	let inspector!: TaskInspector
	mount(defineComponent({
		setup() {
			inspector = provideTaskInspector()
			return () => h('div')
		},
	}), {global: {plugins: [router]}})
	return {router, inspector}
}

describe('useTaskInspector', () => {
	it('tells its own navigations from changes of the page beneath', async () => {
		const {router} = await setup()
		const at = (url: string) => router.resolve(url)

		expect(isInspectorNavigation(at('/projects/1/1?filter=done&task=7'), at('/projects/1/1?filter=done'))).toBe(true)
		expect(isInspectorNavigation(at('/projects/1/1?filter=open&task=7'), at('/projects/1/1?filter=done'))).toBe(false)
		expect(isInspectorNavigation(at('/projects/1/2?task=7'), at('/projects/1/1'))).toBe(false)
	})

	it('reads the task from the url of a page with task lists only', async () => {
		const {router, inspector} = await setup('/projects/1/1?task=7')
		expect(inspector.taskId.value).toBe(7)

		await router.push('/tasks/3?task=7')
		expect(inspector.taskId.value).toBeNull()

		await router.push('/projects/1/1?task=nope')
		expect(inspector.taskId.value).toBeNull()
	})

	it('adds one history entry on open and replaces it when switching', async () => {
		const {router, inspector} = await setup()
		const push = vi.spyOn(router, 'push')
		const replace = vi.spyOn(router, 'replace')

		inspector.open(7)
		await flushPromises()
		inspector.open(8)
		await flushPromises()

		expect(push).toHaveBeenCalledOnce()
		expect(replace).toHaveBeenCalledOnce()
		expect(router.currentRoute.value.query).toEqual({filter: 'done', task: '8'})
	})

	it('removes only the task from the url when closed', async () => {
		const {router, inspector} = await setup('/projects/1/1?filter=done&task=7')

		await inspector.close()

		expect(router.currentRoute.value.query).toEqual({filter: 'done'})
	})

	it('goes back when the previous entry is the closed view', async () => {
		const {router, inspector} = await setup()
		inspector.open(7)
		await flushPromises()
		Object.assign(router.options.history.state, {back: '/projects/1/1?filter=done'})
		const back = vi.spyOn(router, 'back')

		await inspector.close()

		expect(back).toHaveBeenCalledOnce()
	})

	it('leaves modified clicks to the link', async () => {
		const {inspector} = await setup()
		const open = vi.spyOn(inspector, 'open')
		const modified = new MouseEvent('click', {metaKey: true, cancelable: true})
		openInInspector(inspector, 7, modified)

		expect(open).not.toHaveBeenCalled()
		expect(modified.defaultPrevented).toBe(false)

		const plain = new MouseEvent('click', {cancelable: true})
		openInInspector(inspector, 7, plain)

		expect(open).toHaveBeenCalledWith(7)
		expect(plain.defaultPrevented).toBe(true)
	})
})
