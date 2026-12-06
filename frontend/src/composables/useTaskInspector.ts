import {computed, inject, provide, type ComputedRef, type InjectionKey} from 'vue'
import {useRoute, useRouter, type RouteLocationNormalized} from 'vue-router'

export const TASK_INSPECTOR_QUERY = 'task'
// Pages whose task lists have the panel.
export const TASK_INSPECTOR_ROUTES: unknown[] = ['project.view', 'home', 'tasks.range']

// A navigation which only opens, switches or closes the panel leaves the page beneath it alone.
type NavigationEnd = Pick<RouteLocationNormalized, 'path' | 'query'>

export function isInspectorNavigation(to: NavigationEnd, from: NavigationEnd) {
	const withoutTask = ({[TASK_INSPECTOR_QUERY]: _task, ...query}: RouteLocationNormalized['query']) =>
		JSON.stringify(Object.entries(query).sort(([a], [b]) => a.localeCompare(b)))
	return to.path === from.path &&
		to.query[TASK_INSPECTOR_QUERY] !== from.query[TASK_INSPECTOR_QUERY] &&
		withoutTask(to.query) === withoutTask(from.query)
}

export interface TaskInspector {
	// The task shown in the panel, taken from the url.
	taskId: ComputedRef<number | null>
	open: (taskId: number) => void
	close: () => Promise<void>
}

const taskInspectorKey: InjectionKey<TaskInspector> = Symbol('taskInspector')

function createTaskInspector(): TaskInspector {
	const route = useRoute()
	const router = useRouter()

	const taskId = computed(() => {
		// Project views are kept alive, so the route can belong to another page.
		if (!TASK_INSPECTOR_ROUTES.includes(route.name)) {
			return null
		}
		const id = Number(route.query[TASK_INSPECTOR_QUERY])
		return Number.isInteger(id) && id > 0 ? id : null
	})

	function open(id: number) {
		if (taskId.value === id) {
			return
		}

		const location = {
			path: route.path,
			query: {...route.query, [TASK_INSPECTOR_QUERY]: String(id)},
			hash: route.hash,
		}
		// Only opening adds a history entry, so one "back" closes the panel however often it switched.
		if (taskId.value === null) {
			router.push(location)
		} else {
			router.replace(location)
		}
	}

	async function close() {
		if (taskId.value === null) {
			return
		}

		const {[TASK_INSPECTOR_QUERY]: _task, ...query} = route.query
		const closed = {path: route.path, query, hash: route.hash}
		const back = router.options.history.state.back

		if (typeof back === 'string' && router.resolve(back).fullPath === router.resolve(closed).fullPath) {
			router.back()
			return
		}

		await router.replace(closed)
	}

	return {taskId, open, close}
}

export function provideTaskInspector(): TaskInspector {
	const inspector = createTaskInspector()
	provide(taskInspectorKey, inspector)
	return inspector
}

// null outside the lists which have a panel: task links navigate as usual there.
export function useTaskInspector(): TaskInspector | null {
	return inject(taskInspectorKey, null)
}

// Modified clicks stay with the link, so a task can still be opened as a full page in a new tab.
export function openInInspector(inspector: TaskInspector | null, taskId: number, event: MouseEvent) {
	if (
		inspector === null ||
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
	) {
		return
	}

	event.preventDefault()
	inspector.open(taskId)
}
