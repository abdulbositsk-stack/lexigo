/*
  SortableJS drag-to-reorder for a .class-grid of cards whose "+ New" card
  stays pinned last (legacy initGroupTypeSortable / initUnitSortable).
  Sortable moves DOM nodes itself, which would fight Vue's v-for, so every
  drop is undone in the DOM and reported as `onMove(fromIndex, toIndex)`
  (indexes among the draggable cards); the caller reorders the data and Vue
  re-renders.
*/
export function useCardSortable(gridRef, onMove) {
  let instance = null
  let destroyed = false
  let nextSibling = null

  async function mount() {
    const { default: Sortable } = await import('sortablejs')
    if (destroyed || !gridRef.value) return
    instance = new Sortable(gridRef.value, {
      animation: 150,
      handle: '.drag-handle',
      filter: '.class-add-card',
      draggable: '.class-card:not(.class-add-card)',
      onStart(evt) {
        // Vue's v-for anchors are text nodes, so remember the exact sibling.
        nextSibling = evt.item.nextSibling
      },
      onEnd(evt) {
        const { item, from, oldDraggableIndex, newDraggableIndex } = evt
        // Put the node back where Vue left it.
        from.insertBefore(item, nextSibling)
        nextSibling = null
        if (oldDraggableIndex !== newDraggableIndex) onMove(oldDraggableIndex, newDraggableIndex)
      },
    })
  }

  function destroy() {
    destroyed = true
    if (instance) instance.destroy()
    instance = null
  }

  return { mount, destroy }
}
