import {PinIcon} from '@sanity/icons/Pin'
import moment from 'moment'
import {defineField, defineType} from 'sanity'

export const clubEventType = defineType({
  name: 'clubEvent',
  title: 'Club Event',
  type: 'document',
  icon: PinIcon,
  fields: [
    defineField({
      name: 'date',
      type: 'datetime',
    }),
    defineField({
        name: 'place',
        type: 'reference',
        to: [{type: 'location'}]
    }),
    defineField({
      name: 'remarks',
      type: 'string',
    }),
    defineField({
      name: 'skipEvent',
      title: 'Skip this event',
      type: 'boolean',
      description: 'If enabled, this event will be skipped and the schedule advances one week.',
      initialValue: false,
    }),
  ],
  preview: {
    select: {
      title: 'date',
      location: 'place.name'
    },
    prepare(selection) {
      const {title, location} = selection
      return {
        title: (moment(title)).format('DD.MM.YYYY HH:mm:ss'),
        subtitle: location ? location : 'unknown'
      }
    }
  },
  orderings: [
    {
      title: 'Event Date',
      name: 'eventDateDesc',
      by: [
        {field: 'date', direction: 'desc'}
      ]
    },
    {
      title: 'Event Date (reverse)',
      name: 'eventDateAsc',
      by: [
        {field: 'date', direction: 'asc'}
      ]
    }
  ]
})
