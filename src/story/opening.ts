/** The opening story: the chef loses his spot, his partner brings a cart, and they start again. */
import type { Story } from './types'

export const OPENING: Story = {
  id: 'opening',
  end: 'title',
  scenes: [
    {
      id: 'dream',
      title: { th: 'ความฝันเริ่มต้น', en: 'A Dream Begins' },
      background: 'street-day',
      characters: [{ id: 'chef', position: 'center', expression: 'smile' }],
      mood: 'warm',
      dialogues: [
        {
          speaker: 'chef',
          text: { th: 'วันนี้ลูกค้าเยอะจังเลย!', en: 'So many customers today!' },
          expression: 'excited',
          animation: 'hop',
          sfx: 'serve',
          pauseSec: 0.6,
        },
        {
          speaker: 'chef',
          text: { th: 'ถ้าเรามีร้านเป็นของตัวเองก็คงดีนะ', en: "Wouldn't it be nice to have a shop of our own?" },
          expression: 'smile',
        },
      ],
    },
    {
      id: 'setback',
      title: { th: 'อุปสรรคที่ไม่คาดคิด', en: 'A Sudden Setback' },
      background: 'street-evening',
      characters: [{ id: 'chef', position: 'left', expression: 'smile' }],
      mood: 'soft',
      muted: true,
      dialogues: [
        {
          speaker: 'police',
          text: { th: 'ขอโทษนะครับ พื้นที่นี้ไม่อนุญาตให้ตั้งร้านขายของแล้ว', en: "Excuse me. Vending isn't allowed here anymore." },
          enter: [{ id: 'police', position: 'right', expression: 'stern' }],
          react: { chef: 'surprised' },
          pauseSec: 0.6,
        },
        {
          speaker: 'chef',
          text: { th: 'เอ๊ะ... แล้วผมจะทำยังไงดีครับ?', en: 'Huh... then what am I supposed to do?' },
          expression: 'worried',
          animation: 'shake',
        },
        {
          speaker: 'police',
          text: { th: 'ต้องขอให้ย้ายร้านออกจากตรงนี้ครับ', en: "I'll have to ask you to move your stall." },
          expression: 'sorry',
          react: { chef: 'sad' },
        },
      ],
    },
    {
      id: 'alone',
      title: { th: 'คนที่เชื่อในตัวเรา', en: 'Someone Who Believes in You' },
      background: 'street-closed',
      characters: [{ id: 'chef', position: 'center', expression: 'sad' }],
      mood: 'soft',
      dialogues: [
        {
          speaker: 'partner',
          text: { th: 'เป็นอะไรไป? ทำไมทำหน้าแบบนั้นล่ะ', en: "What's wrong? Why the long face?" },
          enter: [
            { id: 'chef', position: 'left' },
            { id: 'partner', position: 'right', expression: 'worried' },
          ],
          pauseSec: 1,
        },
        {
          speaker: 'chef',
          text: { th: 'ร้านของเราต้องปิดแล้ว...', en: 'Our stall has to close...' },
          expression: 'crying',
          animation: 'droop',
        },
        {
          speaker: 'partner',
          text: { th: 'ไม่เป็นไรนะ เรายังเริ่มใหม่ได้เสมอ', en: "It's okay. We can always start again." },
          expression: 'caring',
          react: { chef: 'sad' },
        },
        {
          speaker: 'partner',
          text: { th: 'ฉันมีอะไรจะให้ดูด้วยล่ะ!', en: 'I have something to show you!' },
          expression: 'excited',
          animation: 'hop',
          react: { chef: 'curious' },
        },
      ],
    },
    {
      id: 'cart',
      title: { th: 'จุดเริ่มต้นใหม่', en: 'A New Beginning' },
      background: 'new-cart',
      characters: [
        { id: 'chef', position: 'left', expression: 'surprised' },
        { id: 'partner', position: 'right', expression: 'smile' },
      ],
      mood: 'warm',
      dialogues: [
        {
          speaker: 'chef',
          text: { th: 'นี่มัน... รถเข็นขายอาหารเหรอ?', en: 'Is this... a food cart?' },
          sfx: 'unlock',
          pauseSec: 0.8,
        },
        {
          speaker: 'partner',
          text: { th: 'ใช่แล้ว! ต่อไปเราจะขายของด้วยรถเข็นคันนี้กัน', en: "Yep! From now on, we'll sell from this cart." },
          expression: 'confident',
        },
        {
          speaker: 'chef',
          text: { th: 'ขอบคุณนะ... เราจะพยายามให้เต็มที่เลย!', en: "Thank you... We'll give it everything we've got!" },
          expression: 'proud',
          react: { partner: 'laugh' },
        },
      ],
    },
    {
      id: 'journey',
      title: { th: 'การเดินทางเริ่มต้นขึ้น', en: 'The Journey Begins' },
      background: 'new-cart',
      characters: [
        { id: 'chef', position: 'left', expression: 'confident' },
        { id: 'partner', position: 'right', expression: 'smile' },
      ],
      mood: 'warm',
      dialogues: [
        { speaker: 'chef', text: { th: 'พร้อมหรือยัง?', en: 'Ready?' } },
        {
          speaker: 'partner',
          text: { th: 'พร้อมแล้ว!', en: 'Ready!' },
          expression: 'excited',
          animation: 'hop',
        },
        {
          speaker: 'chef',
          text: { th: 'งั้น... เปิดร้านกันเลย!', en: "Then... let's open up shop!" },
          expression: 'excited',
          animation: 'hop',
          react: { partner: 'laugh' },
          sfx: 'buy',
        },
      ],
    },
  ],
}
