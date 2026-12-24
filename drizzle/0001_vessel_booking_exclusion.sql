-- A vessel can hold one batch at a time. While a batch is planned, fermenting or conditioning,
-- its booking [occupied_from, occupied_until) may not overlap another such booking of the same
-- vessel. btree_gist lets the GiST index compare the uuid with "=" next to the range "&&".
-- (btree_gist is a trusted extension, so the database owner can create it.)
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_vessel_no_overlap" EXCLUDE USING gist (
	"vessel_id" WITH =,
	daterange("occupied_from", "occupied_until", '[)') WITH &&
) WHERE ("status" IN ('planned', 'fermenting', 'conditioning'));
