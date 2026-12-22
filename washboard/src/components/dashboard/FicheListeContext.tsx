'use client'

import { createContext, useContext } from 'react'
import type { ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'

/** Ce que le cadre sait déjà du laveur : de quoi montrer la liste « Plus » et son nom avant la réponse du serveur. */
export const FicheListeContext = createContext<ReglagesListeProps | null>(null)
export const useFicheListe = () => useContext(FicheListeContext)
