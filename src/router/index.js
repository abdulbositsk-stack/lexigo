import { createRouter, createWebHistory } from 'vue-router'
import { useSession } from '../stores/session'

/*
  Route meta:
    landing    - hides the floating Back / Home buttons (legacy landing screens)
    fullscreen - rendered outside the frosted .app-wrap panel (its backdrop-filter
                 would otherwise trap position:fixed children)
    menuPage   - toggles body.menu-page (main menu drops the frosted panel)
    classBar   - shows the global "← Main Menu · <class>" bar
    noMode     - reachable before Kids/Adult has been chosen
*/
const routes = [
  { path: '/', name: 'mode-select', component: () => import('../views/ModeSelectView.vue'), meta: { landing: true, fullscreen: true, noMode: true } },
  { path: '/kids', name: 'kids-welcome', component: () => import('../views/KidsWelcomeView.vue'), meta: { landing: true, fullscreen: true } },
  { path: '/adult', name: 'adult-welcome', component: () => import('../views/AdultWelcomeView.vue'), meta: { landing: true, fullscreen: true } },
  { path: '/menu', name: 'menu', component: () => import('../views/MainMenuView.vue'), meta: { landing: true, menuPage: true } },

  { path: '/classes', name: 'classes', component: () => import('../views/ClassesView.vue') },
  { path: '/classes/:id', name: 'class-hub', component: () => import('../views/ClassHubView.vue'), props: (r) => ({ id: r.params.id, subview: null }), meta: { classBar: true } },
  { path: '/classes/:id/words', name: 'class-words', component: () => import('../views/ClassHubView.vue'), props: (r) => ({ id: r.params.id, subview: 'words' }), meta: { classBar: true } },
  { path: '/classes/:id/progress', name: 'class-progress', component: () => import('../views/ClassHubView.vue'), props: (r) => ({ id: r.params.id, subview: 'progress' }), meta: { classBar: true } },
  { path: '/classes/:id/quiz', name: 'quiz', component: () => import('../views/QuizView.vue'), props: true, meta: { classBar: true } },
  { path: '/classes/:id/battle', name: 'battle', component: () => import('../views/BattleView.vue'), props: true, meta: { fullscreen: true } },

  { path: '/library', name: 'library', component: () => import('../views/LibraryView.vue') },
  { path: '/library/:groupTypeId', name: 'library-units', component: () => import('../views/LibraryUnitsView.vue'), props: true },
  { path: '/library/:groupTypeId/units/:unitId', name: 'unit-editor', component: () => import('../views/UnitEditorView.vue'), props: true },
  { path: '/packages/new', name: 'create-package', component: () => import('../views/CreatePackageView.vue') },

  { path: '/progress', name: 'all-progress', component: () => import('../views/AllProgressView.vue') },
  { path: '/progress/:classId', name: 'group-progress', component: () => import('../views/GroupProgressView.vue'), props: true },
  { path: '/progress/:classId/students/:name', name: 'student-progress', component: () => import('../views/StudentProgressView.vue'), props: true },

  { path: '/settings', name: 'settings', component: () => import('../views/SettingsView.vue') },

  { path: '/explore', name: 'explore', component: () => import('../views/ExploreView.vue') },
  { path: '/explore/:listId', name: 'public-list', component: () => import('../views/PublicListView.vue'), props: true },
  { path: '/publish', name: 'publish', component: () => import('../views/PublishView.vue') },
  { path: '/publish/:listId', name: 'publish-edit', component: () => import('../views/PublishView.vue'), props: true },
  { path: '/my-lists', name: 'my-lists', component: () => import('../views/MyListsView.vue') },
  { path: '/login', name: 'login', component: () => import('../views/AuthView.vue'), props: { mode: 'login' }, meta: { noMode: true } },
  { path: '/register', name: 'register', component: () => import('../views/AuthView.vue'), props: { mode: 'register' }, meta: { noMode: true } },
  { path: '/account', name: 'account', component: () => import('../views/AccountView.vue') },

  { path: '/word-bank', redirect: '/explore' },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: (to, from, saved) => saved || { top: 0 },
})

// Every screen except mode-select needs Kids/Adult chosen first.
router.beforeEach((to) => {
  const session = useSession()
  if (!to.meta.noMode && !session.mode) return { name: 'mode-select' }
})

export default router
