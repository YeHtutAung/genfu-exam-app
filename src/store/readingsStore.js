import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// Learner preference: show furigana over kanji. Saved on the device; on by default.
const useReadingsStore = create(
  persist(
    (set) => ({
      showReadings: true,
      toggleReadings: () => set(state => ({ showReadings: !state.showReadings })),
    }),
    { name: 'genfu-show-readings' }
  )
)

export default useReadingsStore
