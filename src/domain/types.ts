export type Status = 'underground' | 'ground' | 'sky'
export type IdentifierType = 'number' | 'color'
export interface Station { id: string; name: string; lat: number; lng: number; status: Status | null; defaultFloor: number | null }
export interface Line { id: string; identifierType: IdentifierType; identifier: string; displayColor: string }
export interface RailEdge { id: string; lineId: string; a: string; b: string }
export interface WalkEdge { id: string; a: string; b: string }
export interface StationLineFloor { stationId: string; lineId: string; floor: number | null }
export interface Camera2D { lng: number; lat: number; zoom: number }
export interface Project {
  id: string; name: string; createdAt: number; updatedAt: number; schemaVersion: number; revision: number
  identifierMode: IdentifierType | null
  stations: Station[]; lines: Line[]; railEdges: RailEdge[]; walkEdges: WalkEdge[]
  floors: StationLineFloor[]
  colorLedger: Record<string, string>
  camera2D: Camera2D | null
}
export class DomainError extends Error { constructor(public code: string, message: string) { super(message) } }
