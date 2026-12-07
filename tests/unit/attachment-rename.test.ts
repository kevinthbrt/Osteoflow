import { describe, it, expect } from 'vitest'
import { splitExtension, withSameExtension } from '@/components/consultations/attachment-name-editor'
import { sanitizeFileName, isValidPatientId, isValidDraftFileId } from '@/lib/draft-files'

describe('renommage des pièces jointes', () => {
  it('sépare le nom et l’extension', () => {
    expect(splitExtension('IRM genou.jpg')).toEqual({ base: 'IRM genou', ext: '.jpg' })
    expect(splitExtension('compte.rendu.pdf')).toEqual({ base: 'compte.rendu', ext: '.pdf' })
    expect(splitExtension('sans-extension')).toEqual({ base: 'sans-extension', ext: '' })
  })

  it('garde toujours l’extension d’origine', () => {
    expect(withSameExtension('photo-20261129.jpg', 'Radio cervicale')).toBe('Radio cervicale.jpg')
    expect(withSameExtension('scan.pdf', '  IRM   lombaire ')).toBe('IRM lombaire.pdf')
  })

  it('refuse un nom vide et neutralise les caractères interdits', () => {
    expect(withSameExtension('a.jpg', '   ')).toBeNull()
    expect(withSameExtension('a.jpg', '../x/y')).toBe('.._x_y.jpg')
    expect(sanitizeFileName('a/b\\c:d.pdf')).toBe('a_b_c_d.pdf')
    expect(sanitizeFileName('', 'document')).toBe('document')
  })

  it('n’accepte que des identifiants sûrs pour les dossiers de brouillon', () => {
    expect(isValidPatientId('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')).toBe(true)
    expect(isValidPatientId('../etc')).toBe(false)
    expect(isValidDraftFileId('0123456789abcdef0123456789abcdef')).toBe(true)
    expect(isValidDraftFileId('../../x')).toBe(false)
  })
})
