<script setup>
// Legacy renderBattleBanner(): the Battle Round call-to-action on the class hub.
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../../stores/workspace'
import { useClassroom } from '../../stores/classroom'
import { battleAlreadyRunToday, battleBannerSub, todaysBattleFinalists } from '../../lib/battle'

const props = defineProps({ classId: { type: String, required: true } })
const workspace = useWorkspace()
const classroom = useClassroom()
const router = useRouter()

const finalists = computed(() => todaysBattleFinalists(workspace.resultsFor(props.classId), (n) => workspace.isAbsent(props.classId, n)))
const sub = computed(() => {
  const roster = workspace.doc.perClass[props.classId]?.roster || []
  return battleBannerSub({
    finalistCount: finalists.value.length,
    everyoneDone: roster.length > 0 && classroom.remainingTodayCount(props.classId) === 0,
    ranToday: battleAlreadyRunToday(workspace.battlesFor(props.classId)),
  })
})

const openBattleSetup = () => router.push({ name: 'battle', params: { id: props.classId } })
</script>

<template>
  <div id="battleBannerSlot">
    <div class="battle-cta">
      <div class="battle-cta-top">
        <span class="battle-cta-icon">&#9876;&#65039;</span>
        <span class="battle-cta-title">BATTLE ROUND</span>
      </div>
      <div class="battle-cta-sub">{{ sub }}</div>
      <div v-if="finalists.length" class="battle-finalist-chips">
        <span v-for="n in finalists" :key="n">{{ n }}</span>
      </div>
      <button class="btn battle-cta-btn" @click="openBattleSetup">&#9876;&#65039; ENTER BATTLE ARENA</button>
    </div>
  </div>
</template>
