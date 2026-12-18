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
        to: [{type: 'location'}],
        hidden: ({document}) => document?.skipEvent === true,
    }),
    defineField({
      name: 'remarks',
      type: 'string',
    }),
    defineField({
      name: 'skipEvent',
      title: 'Lauf fällt aus',
      type: 'boolean',
      description:
        'Cancels the club run on this day, including runs that only come from the rotation. Only the date is needed.',
      initialValue: false,
    }),
    defineField({
      name: 'skipReason',
      title: 'Grund',
      type: 'string',
      description: 'Optional, shown on the website (e.g. "Weihnachten").',
      hidden: ({document}) => document?.skipEvent !== true,
    }),
  ],
  preview: {
    select: {
      title: 'date',
      location: 'place.name',
      skipEvent: 'skipEvent',
      skipReason: 'skipReason',
    },
    prepare(selection) {
      const {title, location, skipEvent, skipReason} = selection
      const skipped = skipReason ? `fällt aus (${skipReason})` : 'fällt aus'
      return {
        title: (moment(title)).format('DD.MM.YYYY HH:mm:ss'),
        subtitle: skipEvent ? skipped : location ? location : 'unknown'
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
