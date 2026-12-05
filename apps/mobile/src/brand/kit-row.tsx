import { randomUUID } from 'expo-crypto'
import { useState } from 'react'
import { FlatList, StyleSheet } from 'react-native'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ButtonText } from '@/components/ui/button'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import type { BrandKit } from './brand-kit'
import {
  createKit,
  deleteKit,
  duplicateKit,
  renameKit,
  setActiveKit,
} from './brand-library'
import { BrandNameDialog } from './brand-name-dialog'
import { updateBrandLibrary, useBrandLibrary } from './brand-store'
import { KitCard, NewKitCard } from './kit-card'

type Naming = { kind: 'new' } | { kind: 'rename'; kit: BrandKit }

export function KitRow() {
  const kits = useBrandLibrary((library) => library.kits)
  const activeId = useBrandLibrary((library) => library.activeId)
  const [naming, setNaming] = useState<Naming | null>(null)
  const [namingOpen, setNamingOpen] = useState(false)
  const [deleting, setDeleting] = useState<BrandKit | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  return (
    <>
      <FlatList
        horizontal
        data={kits}
        extraData={activeId}
        keyExtractor={kitKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => (
          <KitCard
            kit={item}
            active={item.id === activeId}
            deletable={kits.length > 1}
            onActivate={activate}
            onRename={(target) => {
              setNaming({ kind: 'rename', kit: target })
              setNamingOpen(true)
            }}
            onDuplicate={duplicate}
            onDelete={(target) => {
              setDeleting(target)
              setDeleteOpen(true)
            }}
          />
        )}
        ListFooterComponent={
          <NewKitCard
            onPress={() => {
              setNaming({ kind: 'new' })
              setNamingOpen(true)
            }}
          />
        }
      />
      <BrandNameDialog
        open={namingOpen}
        title={
          naming?.kind === 'rename'
            ? strings.brand.renameKitTitle
            : strings.brand.newKitTitle
        }
        label={strings.brand.kitNameLabel}
        name={naming?.kind === 'rename' ? naming.kit.name : ''}
        required
        onOpenChange={setNamingOpen}
        onSave={(name) => {
          if (naming?.kind === 'rename')
            updateBrandLibrary((library) =>
              renameKit(library, naming.kit.id, name)
            )
          if (naming?.kind === 'new')
            updateBrandLibrary((library) =>
              createKit(library, randomUUID(), name)
            )
          setNamingOpen(false)
        }}
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{strings.brand.deleteKitTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {strings.brand.deleteKitMessage(deleting?.name ?? '')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              <ButtonText>{strings.common.cancel}</ButtonText>
            </AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              onPress={() => {
                if (deleting)
                  updateBrandLibrary((library) =>
                    deleteKit(library, deleting.id)
                  )
              }}
            >
              <ButtonText>{strings.common.delete}</ButtonText>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

const kitKey = (kit: BrandKit) => kit.id

const activate = (kitId: string) =>
  updateBrandLibrary((library) => setActiveKit(library, kitId))

const duplicate = (kit: BrandKit) =>
  updateBrandLibrary((library) =>
    duplicateKit(
      library,
      kit.id,
      randomUUID(),
      strings.brand.copyName(kit.name)
    )
  )

const styles = StyleSheet.create({
  row: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
  },
})
