/* Sarath & Aswani — hand-made Kerala wedding card (sarath-aswani).
   Kept out of the gallery by the empty ".hidden" file. Open it in the editor with:  create-invitation?template=sarath-aswani
   Text, date, venue and phone are editable; the photos and artwork are fixed (assets/). */
(function () {
  var def = {
    id: 'sarath-aswani',
    name: 'Sarath & Aswani — Wedding',
    occasion: 'Wedding',
    categories: ['Wedding'],
    tag: 'Wedding · Envelope, scratch card & photo gallery',
    card: 'templates/sarath-aswani/og.jpg',
    required: ['groom', 'bride', 'date'],
    requiredLabels: { groom: 'Groom name', bride: 'Bride name', date: 'Wedding date' },
    title: function (d) { return (d.groom || '') + ' & ' + (d.bride || '') + ' · Wedding'; },
    defaults: {
      groom: 'Sarath', bride: 'Aswani',
      date: '2026-12-03', time: '11:55', calendarNote: '1202 Vrischikam 17',
      groomParents: 'Mr. Rajappan Nair & Mrs. Shanthakumari', groomHome: 'Mattathil, Kangazha, Pathanadu',
      brideParents: 'Mr. Surendran & Mrs. Lekha Surendran', brideHome: 'Kendramangalam, Eravinalloor, Puthuppally',
      eventName: 'Muhurtham', eventTime: '11:55 am – 12:15 pm', eventPlace: 'Thrikkayil Sree Subramanya Swami Temple',
      venueName: 'Puthuppally Eravinalloor\nThrikkayil Sree Subramanya\nSwami Temple', venueAddress: 'Eravinalloor, Puthuppally, Kottayam',
      phone: '+91 98464 96578', mapQuery: 'Eravinalloor Thrikkayil Sree Subramanya Swami Temple Puthuppally Kottayam',
      closing: 'We eagerly await celebrating this special day with you'
    },
    schema: [
      { title: 'Couple', target: '#hero', fields: [
        { type: 'text', path: 'groom', label: 'Groom name', max: 24 },
        { type: 'text', path: 'bride', label: 'Bride name', max: 24 }
      ] },
      { title: 'Date & Countdown', target: '#date', fields: [
        { type: 'date', path: 'date', label: 'Wedding date' },
        { type: 'time', path: 'time', label: 'Muhurtham starts (countdown)' },
        { type: 'text', path: 'calendarNote', label: 'Malayalam calendar date (optional)', max: 40 }
      ] },
      { title: 'Bride & Groom families', target: '#couple', fields: [
        { type: 'text', path: 'groomParents', label: 'Groom — son of', max: 80 },
        { type: 'text', path: 'groomHome', label: 'Groom — house / place', max: 80 },
        { type: 'text', path: 'brideParents', label: 'Bride — daughter of', max: 80 },
        { type: 'text', path: 'brideHome', label: 'Bride — house / place', max: 80 }
      ] },
      { title: 'Event', target: '#events', fields: [
        { type: 'text', path: 'eventName', label: 'Event name', max: 30 },
        { type: 'text', path: 'eventTime', label: 'Time shown on the card', max: 40 },
        { type: 'text', path: 'eventPlace', label: 'Place (short)', max: 80 }
      ] },
      { title: 'Venue & Contact', target: '#venue', fields: [
        { type: 'textarea', path: 'venueName', label: 'Venue name', rows: 3, max: 120, hint: 'Use a new line to break the text.' },
        { type: 'text', path: 'venueAddress', label: 'Address', max: 120 },
        { type: 'text', path: 'phone', label: 'Phone number (Call button)', max: 20 },
        { type: 'text', path: 'mapQuery', label: 'Google Maps search text', max: 160, hint: 'Used for the map and the Directions button.' }
      ] },
      { title: 'Closing message', target: '#closing', fields: [
        { type: 'text', path: 'closing', label: 'Message above the names', max: 90 }
      ] }
    ]
  };
  if (window.InvitationPlatform) window.InvitationPlatform.register(def); else window.INV_DEF = def;
})();
