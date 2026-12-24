/**
 * What is fermenting. The kind decides which measurements matter (gravity for sugar ferments,
 * pH for lacto and kombucha), how much headspace a vessel should keep, and the packaging guard.
 */
export const BATCH_KINDS = [
	'beer',
	'wine',
	'cider',
	'mead',
	'kombucha',
	'vegetables',
	'hot_sauce',
	'other'
] as const;
export type BatchKind = (typeof BATCH_KINDS)[number];

export interface KindInfo {
	label: string;
	/** Specific gravity drives progress, ABV and the "stable" check. */
	tracksGravity: boolean;
	/** pH drives progress (sourness / safety target set by the brewer). */
	tracksPh: boolean;
	/** Share of the vessel to leave empty (foam, krausen, brine expansion). A warning, not a rule. */
	headspace: number;
}

export const KINDS: Record<BatchKind, KindInfo> = {
	beer: { label: 'Beer', tracksGravity: true, tracksPh: false, headspace: 0.15 },
	wine: { label: 'Wine', tracksGravity: true, tracksPh: false, headspace: 0.1 },
	cider: { label: 'Cider', tracksGravity: true, tracksPh: false, headspace: 0.15 },
	mead: { label: 'Mead', tracksGravity: true, tracksPh: false, headspace: 0.15 },
	kombucha: { label: 'Kombucha', tracksGravity: false, tracksPh: true, headspace: 0.1 },
	vegetables: {
		label: 'Vegetables (kraut, kimchi, pickles)',
		tracksGravity: false,
		tracksPh: true,
		headspace: 0.2
	},
	hot_sauce: { label: 'Hot sauce mash', tracksGravity: false, tracksPh: true, headspace: 0.2 },
	other: { label: 'Other', tracksGravity: false, tracksPh: false, headspace: 0.1 }
};

export const kindLabel = (kind: BatchKind) => KINDS[kind].label;

export const VESSEL_KINDS = [
	'bucket',
	'carboy',
	'conical',
	'crock',
	'jar',
	'keg',
	'other'
] as const;
export type VesselKind = (typeof VESSEL_KINDS)[number];

export const VESSEL_KIND_LABELS: Record<VesselKind, string> = {
	bucket: 'Bucket',
	carboy: 'Carboy / demijohn',
	conical: 'Conical fermenter',
	crock: 'Crock',
	jar: 'Jar',
	keg: 'Keg',
	other: 'Other'
};
