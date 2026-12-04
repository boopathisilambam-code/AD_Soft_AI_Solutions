/* Blush Envelope — Kerala wedding (id: sarath-aswani).
   Built for the Sarath & Aswani wedding; its two published links (sarath-aswani-cfd94z / -jaj85e) use this design,
   so keep the folder name and the photo defaults below, or those invitations will change.
   Editable: names, dates, families, event, venue, phone, map, closing text, photos and music. Artwork (assets/) is fixed. */
(function () {
  var def = {
    id: 'sarath-aswani',
    name: 'Blush Envelope — Kerala Wedding',
    occasion: 'Wedding',
    categories: ['Wedding'],
    tag: 'Wedding · Envelope, scratch card & photo gallery',
    card: 'templates/sarath-aswani/card.jpg',
    required: ['groom', 'bride', 'date'],
    requiredLabels: { groom: 'Groom name', bride: 'Bride name', date: 'Wedding date' },
    title: function (d) { return (d.groom || '') + ' & ' + (d.bride || '') + ' · Wedding'; },
    defaults: {
      groom: 'Sarath', bride: 'Aswani',
      heroImage: './assets/banner-1.webp', heroImage2: './assets/banner-2.webp',
      date: '2026-12-03', time: '11:55', calendarNote: '1202 Vrischikam 17',
      groomParents: 'Mr. Rajappan Nair & Mrs. Shanthakumari', groomHome: 'Mattathil, Kangazha, Pathanadu',
      brideParents: 'Mr. Surendran & Mrs. Lekha Surendran', brideHome: 'Kendramangalam, Eravinalloor, Puthuppally',
      groomPhoto: './assets/groom.webp', bridePhoto: './assets/bride.webp',
      eventName: 'Muhurtham', eventTime: '11:55 am – 12:15 pm', eventPlace: 'Thrikkayil Sree Subramanya Swami Temple',
      eventPhoto: './assets/events-bg.webp',
      venueName: 'Puthuppally Eravinalloor\nThrikkayil Sree Subramanya\nSwami Temple', venueAddress: 'Eravinalloor, Puthuppally, Kottayam',
      venuePhoto: './assets/venue.webp',
      phone: '+91 98765 43210', mapQuery: 'Eravinalloor Thrikkayil Sree Subramanya Swami Temple Puthuppally Kottayam',
      gallery: [
        { image: './assets/moment-car.webp', caption: 'Sarath and Aswani with the red vintage car' },
        { image: './assets/moment-scooter.webp', caption: 'Sarath and Aswani on a vintage scooter' },
        { image: './assets/moment-love-story.webp', caption: 'A true love story never ends' },
        { image: './assets/moment-1.webp', caption: '' },
        { image: './assets/moment-2.webp', caption: '' },
        { image: './assets/moment-3.webp', caption: '' },
        { image: './assets/moment-4.webp', caption: '' },
        { image: './assets/moment-5.webp', caption: '' }
      ],
      closing: 'We eagerly await celebrating this special day with you',
      music: ''
    },
    schema: [
      { title: 'Couple', target: '#hero', fields: [
        { type: 'text', path: 'groom', label: 'Groom name', max: 24 },
        { type: 'text', path: 'bride', label: 'Bride name', max: 24 },
        { type: 'image', path: 'heroImage', label: 'Front photo', hint: 'Portrait photo of the couple (names are written over it).' },
        { type: 'image', path: 'heroImage2', label: 'Second front photo (fades in)', hint: 'Optional. Leave empty to use only the front photo.' }
      ] },
      { title: 'Date & Countdown', target: '#date', fields: [
        { type: 'date', path: 'date', label: 'Wedding date' },
        { type: 'time', path: 'time', label: 'Muhurtham starts (countdown)' },
        { type: 'text', path: 'calendarNote', label: 'Malayalam calendar date (optional)', max: 40 }
      ] },
      { title: 'Bride & Groom', target: '#couple', fields: [
        { type: 'text', path: 'groomParents', label: 'Groom — son of', max: 80 },
        { type: 'text', path: 'groomHome', label: 'Groom — house / place', max: 80 },
        { type: 'image', path: 'groomPhoto', label: 'Groom photo' },
        { type: 'text', path: 'brideParents', label: 'Bride — daughter of', max: 80 },
        { type: 'text', path: 'brideHome', label: 'Bride — house / place', max: 80 },
        { type: 'image', path: 'bridePhoto', label: 'Bride photo' }
      ] },
      { title: 'Event', target: '#events', fields: [
        { type: 'text', path: 'eventName', label: 'Event name', max: 30 },
        { type: 'text', path: 'eventTime', label: 'Time shown on the card', max: 40 },
        { type: 'text', path: 'eventPlace', label: 'Place (short)', max: 80 },
        { type: 'image', path: 'eventPhoto', label: 'Event card photo' }
      ] },
      { title: 'Venue & Contact', target: '#venue', fields: [
        { type: 'textarea', path: 'venueName', label: 'Venue name', rows: 3, max: 120, hint: 'Use a new line to break the text.' },
        { type: 'text', path: 'venueAddress', label: 'Address', max: 120 },
        { type: 'image', path: 'venuePhoto', label: 'Venue photo' },
        { type: 'text', path: 'phone', label: 'Phone number (Call button)', max: 20 },
        { type: 'text', path: 'mapQuery', label: 'Google Maps search text', max: 160, hint: 'Used for the map and the Directions button.' }
      ] },
      { title: 'Our Moments', target: '#moments', fields: [
        { type: 'list', path: 'gallery', label: 'Photos', itemTitle: 'caption', itemName: 'photo', max: 12,
          hint: 'The first 3 photos form the collage; all photos scroll in the strip below it.',
          itemDefaults: { image: '', caption: '' },
          fields: [{ key: 'image', label: 'Photo', type: 'image' }, { key: 'caption', label: 'Caption (optional)' }] }
      ] },
      { title: 'Closing & Music', target: '#closing', locked: true, fields: [
        { type: 'text', path: 'closing', label: 'Message above the names', max: 90 },
        { type: 'audio', path: 'music', label: 'Background music', hint: 'Leave empty for the default song.' }
      ] }
    ]
  };
  if (window.InvitationPlatform) window.InvitationPlatform.register(def); else window.INV_DEF = def;
})();
