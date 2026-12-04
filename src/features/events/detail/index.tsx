import { useState } from 'react'
import { Link, getRouteApi } from '@tanstack/react-router'
import { ArrowLeft, ExternalLink, LayoutGrid, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AdminPage } from '../components/admin-page'
import { EventFormDialog } from '../components/event-form-dialog'
import { FloorplanPreview } from '../components/floorplan-preview'
import { StatusBadge } from '../components/status-badge'
import { TablesTab } from '../components/tables-tab'
import { ZonesTab } from '../components/zones-tab'
import {
  useEvent,
  useShapes,
  useTables,
  useTablesRealtime,
  useZones,
} from '../data/api'
import { eventStatusLabel } from '../data/constants'

const route = getRouteApi('/admin/_authenticated/events/$eventId/')

export function EventDetail() {
  const { eventId } = route.useParams()
  const { tab = 'zones' } = route.useSearch()
  const navigate = route.useNavigate()
  const { data: event, error } = useEvent(eventId)
  const { data: zones = [] } = useZones(eventId)
  const { data: tables = [], isLoading } = useTables(eventId)
  const { data: shapes = [] } = useShapes(eventId)
  const [editOpen, setEditOpen] = useState(false)
  useTablesRealtime(eventId)

  return (
    <AdminPage
      title={
        <span className='flex items-center gap-3'>
          <Button asChild variant='ghost' size='icon' className='-ms-2'>
            <Link to='/admin/events' aria-label='กลับ'>
              <ArrowLeft />
            </Link>
          </Button>
          {event?.name ?? '…'}
          {event && (
            <StatusBadge
              status={event.status}
              label={eventStatusLabel[event.status]}
            />
          )}
        </span>
      }
      desc={event?.venue ?? undefined}
      actions={
        <>
          {event && (
            <Button asChild variant='outline'>
              <a href={`/book/${event.slug}`} target='_blank' rel='noreferrer'>
                <ExternalLink /> หน้าจองของลูกค้า
              </a>
            </Button>
          )}
          <Button variant='outline' onClick={() => setEditOpen(true)}>
            <Pencil /> ข้อมูลงาน
          </Button>
          <Button asChild>
            <Link to='/admin/events/$eventId/layout' params={{ eventId }}>
              <LayoutGrid /> เปิดตัวแก้ผัง
            </Link>
          </Button>
        </>
      }
    >
      {error && <p className='text-destructive'>{error.message}</p>}
      <Tabs
        value={tab}
        onValueChange={(v) =>
          navigate({ search: { tab: v as typeof tab }, replace: true })
        }
        className='gap-4'
      >
        <TabsList>
          <TabsTrigger value='zones'>โซนและราคา ({zones.length})</TabsTrigger>
          <TabsTrigger value='tables'>โต๊ะ ({tables.length})</TabsTrigger>
          <TabsTrigger value='plan'>ผัง</TabsTrigger>
        </TabsList>
        {isLoading ? (
          <Skeleton className='h-64' />
        ) : (
          <>
            <TabsContent value='zones'>
              <ZonesTab eventId={eventId} zones={zones} tables={tables} />
            </TabsContent>
            <TabsContent value='tables'>
              <TablesTab eventId={eventId} zones={zones} tables={tables} />
            </TabsContent>
            <TabsContent value='plan'>
              {event && (
                <div className='overflow-auto rounded-md border bg-muted/30 p-2'>
                  <FloorplanPreview
                    event={event}
                    zones={zones}
                    tables={tables}
                    shapes={shapes}
                  />
                </div>
              )}
            </TabsContent>
          </>
        )}
      </Tabs>
      <EventFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        event={event}
      />
    </AdminPage>
  )
}
