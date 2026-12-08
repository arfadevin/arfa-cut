export const SAMPLE_RECIPE = {
  project: 'Sample cut',
  ratio: '16:9',
  fps: 30,
  duration: 12,
  tracks: [
    { id: 't1', kind: 'video', label: 'Opening shot', start: 0, end: 3.5, color: '#A855F7' },
    { id: 't2', kind: 'video', label: 'Product close-up', start: 3.5, end: 7, color: '#A855F7' },
    { id: 't3', kind: 'text', label: 'Bold title', start: 1, end: 5, color: '#8EA2FF' },
    { id: 't4', kind: 'audio', label: 'Voiceover', start: 0, end: 12, color: '#6EE7B7' },
  ],
}

export const MOCK_ASSETS = [
  { id: 'a1', name: 'Poster frame', kind: 'Image', duration: 'still' },
  { id: 'a2', name: 'Logo mark', kind: 'Image', duration: 'still' },
  { id: 'a3', name: 'Whoosh', kind: 'Audio', duration: '0:02' },
  { id: 'a4', name: 'Beat loop', kind: 'Audio', duration: '0:12' },
  { id: 'a5', name: 'Title card', kind: 'Text', duration: '0:04' },
]

export const SAMPLE_TRANSCRIPT = `[00:00] Every edit starts with a mess.
[00:03] So we cut the noise, keep the moments that matter.
[00:07] Paste the transcript, pick a ratio, and Arfa Cut builds the cut.
[00:11] Tweak it by hand, then export.`

export const GUIDE_SECTIONS = [
  {
    title: '1. Get your transcript',
    body: 'Paste a transcript or upload a .txt / .srt file on the Prompt screen. You can also transcribe a recording right on this computer.',
  },
  {
    title: '2. Generate the recipe',
    body: 'Pick the ratio and frame rate, then tap Get the prompt. Arfa Cut turns the transcript into a recipe - a small block of code describing every cut.',
  },
  {
    title: '3. Tweak in the editor',
    body: 'Open Editing, paste the recipe in the Code tab and tap Apply & preview. Everything is editable: layer start, end, text, colour.',
  },
  {
    title: '4. Export',
    body: 'When the preview looks right, hit Export. The recipe can also be saved as a .txt file and opened later.',
  },
]

export const TUTORIAL_STEPS = [
  'Paste the transcript of your video.',
  'Choose a ratio and frame rate.',
  'Generate the prompt and code.',
  'Apply the code in the editor.',
  'Fine-tune the timeline and export.',
]

export const APP_VERSION = '2.4.0 (beta)'

export const SHORTCUTS = [
  { keys: 'Space', action: 'Play / pause the preview' },
  { keys: '← / →', action: 'Step the playhead' },
  { keys: 'Cmd / Ctrl + Z', action: 'Undo' },
  { keys: 'Cmd / Ctrl + Shift + Z', action: 'Redo' },
  { keys: 'Cmd / Ctrl + S', action: 'Save the recipe' },
  { keys: 'Cmd / Ctrl + Enter', action: 'Apply the code' },
]
