import { describe, expect, it } from 'vitest'
import { analyser, compteRendu, examenVide, MUSCLES, normaliserExamen, REFLEXES, ZONES } from '@/lib/examens/neuro-lombaire'

function radiculopathieL5Droite() {
  const e = examenVide()
  e.cote = 'D'
  e.trajet = 'pied'
  e.territoire = ['L5']
  for (const k of Object.keys(e.urgence)) e.urgence[k] = false
  for (const m of MUSCLES) e.force[m.id] = { D: 5, G: 5 }
  e.force['hallux'] = { D: 4, G: 5 }
  for (const r of REFLEXES) e.reflexes[r.id] = { D: 2, G: 2 }
  for (const z of ZONES) e.sensibilite[z.id] = { D: 'N', G: 'N' }
  e.sensibilite['L5'] = { D: 'diminuee', G: 'N' }
  e.babinski = { D: false, G: false }
  e.tests['lasegue'] = { D: { positif: true, angle: '45' }, G: { positif: false, angle: '' } }
  return e
}

describe('examen neurologique lombaire', () => {
  it('ne produit que le titre pour un examen vide', () => {
    expect(compteRendu(examenVide())).toBe('Examen neurologique lombaire')
  })

  it('reconnaît une atteinte L5 droite sur trois plans', () => {
    const a = analyser(radiculopathieL5Droite())
    expect(a.urgence).toEqual([])
    expect(a.central).toBe(false)
    expect(a.forceMin).toMatchObject({ valeur: 4, cote: 'D' })
    expect(a.concordance[0]).toMatchObject({ racine: 'L5', cote: 'D', plans: 3 })
  })

  it('rédige un compte rendu qui ne détaille que l’anormal', () => {
    const t = compteRendu(radiculopathieL5Droite())
    expect(t).toContain('Topographie : côté droit, douleur jusqu’au pied, territoire L5.')
    expect(t).toContain('Pas de signe de queue de cheval')
    expect(t).toContain('extension de l’hallux (L5) D 4/5, G 5/5 ; autres groupes testés à 5/5')
    expect(t).toContain('rotulien normal des deux côtés')
    expect(t).toContain('Sensibilité : L5 D diminuée, G normale ; autres territoires normaux')
    expect(t).toContain('Lasègue D positif à 45°')
    expect(t).toContain('atteinte radiculaire L5 droite (topographie, test et déficit concordants)')
    expect(t).not.toMatch(/[–—]/)
  })

  it('alerte sur un signe de queue de cheval', () => {
    const e = radiculopathieL5Droite()
    e.urgence['selle'] = true
    expect(analyser(e).urgence).toHaveLength(1)
    expect(compteRendu(e)).toContain('urgences le jour même')
  })

  it('signale une force à 3 sur 5 comme avis rapide', () => {
    const e = radiculopathieL5Droite()
    e.force['hallux'] = { D: 3, G: 5 }
    expect(analyser(e).avisRapide[0]).toContain('Force à 3 sur 5')
  })

  it('oriente vers une atteinte centrale si Babinski est positif', () => {
    const e = radiculopathieL5Droite()
    e.babinski = { D: true, G: false }
    expect(analyser(e).central).toBe(true)
    expect(compteRendu(e)).toContain('ce n’est pas une atteinte radiculaire lombaire')
  })

  it('attribue le Lasègue croisé au côté douloureux', () => {
    const e = examenVide()
    e.cote = 'D'
    e.territoire = ['S1']
    e.tests['lasegue-croise'] = { D: { positif: null, angle: '' }, G: { positif: true, angle: '' } }
    expect(analyser(e).concordance[0]).toMatchObject({ racine: 'S1', cote: 'D', plans: 2 })
  })

  it('relit un examen reçu du téléphone sans garder les valeurs invalides', () => {
    const recu = JSON.parse(JSON.stringify(radiculopathieL5Droite()))
    recu.force.hallux = { D: 9, G: '5' }
    recu.cote = '<script>'
    recu.territoire = ['L5', 'X1']
    recu.tests.lasegue.D.angle = '45<b>'
    recu.inconnu = 'ignoré'
    const e = normaliserExamen(recu)
    expect(e.force.hallux).toEqual({ D: null, G: null })
    expect(e.force.quadriceps).toEqual({ D: 5, G: 5 })
    expect(e.cote).toBeNull()
    expect(e.territoire).toEqual(['L5'])
    expect(e.tests.lasegue.D).toEqual({ positif: true, angle: '45' })
    expect(e).not.toHaveProperty('inconnu')
    expect(normaliserExamen('nimporte quoi')).toEqual(examenVide())
  })
})
