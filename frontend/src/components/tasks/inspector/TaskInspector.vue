<template>
	<aside
		ref="panel"
		class="task-inspector d-print-none"
		:aria-label="$t('task.detail.title')"
	>
		<div class="task-inspector__bar">
			<BaseButton
				:to="{ name: 'task.detail', params: {id: taskId} }"
				class="task-inspector__full-page"
			>
				<Icon
					icon="arrow-up-right-from-square"
					class="mie-2"
				/>
				{{ $t('task.detail.openFullPage') }}
			</BaseButton>
			<BaseButton
				class="task-inspector__close"
				:aria-label="$t('task.detail.closeTaskDetail')"
				@click="close()"
			>
				<Icon icon="times" />
			</BaseButton>
		</div>
		<div class="task-inspector__body">
			<!-- Keyed: pending edits are saved when a view unmounts, not when its task id changes. -->
			<TaskDetailView
				:key="taskId"
				:task-id="taskId"
				in-panel
				@close="close()"
				@openTask="inspector.open"
			/>
		</div>
	</aside>
</template>

<script setup lang="ts">
import {defineAsyncComponent, nextTick, ref} from 'vue'
import {useEventListener} from '@vueuse/core'

import BaseButton from '@/components/base/BaseButton.vue'
import type {TaskInspector} from '@/composables/useTaskInspector'
import {isFormField} from '@/helpers/shortcut'

const props = defineProps<{
	taskId: number,
	inspector: TaskInspector,
}>()

const TaskDetailView = defineAsyncComponent(() => import('@/views/tasks/TaskDetailView.vue'))

const panel = ref<HTMLElement | null>(null)

function focusRow(taskId: number) {
	document.querySelector<HTMLElement>(
		`[data-task-id="${taskId}"] > .single-task, tr[data-task-id="${taskId}"] a`,
	)?.focus()
}

async function close() {
	const taskId = props.taskId
	const hadFocus = panel.value?.contains(document.activeElement) || document.activeElement === document.body
	await props.inspector.close()
	await nextTick()
	if (hadFocus) {
		focusRow(taskId)
	}
}

function hasOpenOverlay() {
	if (document.querySelector('dialog[open]')) {
		return true
	}
	try {
		return document.querySelector('[popover="auto"]:popover-open') !== null
	} catch {
		// Browsers without the popover API reject the selector.
		return false
	}
}

useEventListener(document, 'keydown', event => {
	// Fields, popups and dialogs consume Escape first.
	if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || hasOpenOverlay()) {
		return
	}

	const target = event.target
	if (target instanceof HTMLElement && (isFormField(target) || target.isContentEditable)) {
		if (panel.value?.contains(target)) {
			target.blur()
		}
		return
	}

	event.preventDefault()
	close()
})
</script>

<style lang="scss" scoped>
.task-inspector {
	--task-inspector-width: 480px;

	position: fixed;
	inset-block: $navbar-height 0;
	inset-inline-end: 0;
	inline-size: 100%;
	padding-block-end: env(safe-area-inset-bottom);
	display: flex;
	flex-direction: column;
	z-index: 20;
	background: var(--site-background);
	border-inline-start: 1px solid var(--grey-200);
	box-shadow: var(--shadow-lg);
}

// Narrower than this there is no room beside the list, so the panel covers it.
@media screen and (width < 1200px) {
	// The covered list must not scroll along.
	:global(body:has(.task-inspector)) {
		overflow: hidden;
	}
}

@media screen and (width >= 1200px) {
	.task-inspector {
		inline-size: var(--task-inspector-width);
	}

	:global(main.app-content:has(> .task-inspector)) {
		padding-inline-end: calc(480px + .5rem);
	}
}

.task-inspector__bar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 0 .5rem 0 1rem;
	border-block-end: 1px solid var(--grey-200);
}

.task-inspector__full-page {
	display: inline-flex;
	align-items: center;
	min-block-size: 2.75rem;
	color: var(--grey-500);
	font-size: .9rem;
}

.task-inspector__close {
	inline-size: 2.75rem;
	block-size: 2.75rem;
	color: var(--grey-500);
}

.task-inspector__body {
	flex: 1;
	overflow-y: auto;
	overscroll-behavior: contain;
	padding-block-end: 4rem;
}
</style>
