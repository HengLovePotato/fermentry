import { and, asc, count, eq, sql } from 'drizzle-orm';
import type { BatchKind } from '#lib/domain/kinds.ts';
import { db } from '#lib/server/db/index.ts';
import {
	batches,
	recipes,
	recipeSteps,
	type Recipe,
	type RecipeStep
} from '#lib/server/db/schema.ts';
import { notFound, parse } from '#lib/server/errors.ts';
import { recipeSchema } from '#lib/server/validation.ts';
import type { PublicUser } from '#lib/server/services/auth.ts';

export interface StepView {
	id: string;
	dayOffset: number;
	title: string;
	notes: string | null;
}

export interface RecipeView {
	id: string;
	name: string;
	kind: BatchKind;
	style: string | null;
	durationDays: number;
	targetOg: number | null;
	targetFg: number | null;
	targetPh: number | null;
	tempMinC: number | null;
	tempMaxC: number | null;
	notes: string | null;
	stepCount: number;
	batchCount: number;
	createdAt: string;
	updatedAt: string;
}

export interface RecipeDetail extends RecipeView {
	steps: StepView[];
}

function toView(r: Recipe, stepCount: number, batchCount: number): RecipeView {
	return {
		id: r.id,
		name: r.name,
		kind: r.kind,
		style: r.style,
		durationDays: r.durationDays,
		targetOg: r.targetOg,
		targetFg: r.targetFg,
		targetPh: r.targetPh,
		tempMinC: r.tempMinC,
		tempMaxC: r.tempMaxC,
		notes: r.notes,
		stepCount,
		batchCount,
		createdAt: r.createdAt.toISOString(),
		updatedAt: r.updatedAt.toISOString()
	};
}

const toStep = (s: RecipeStep): StepView => ({
	id: s.id,
	dayOffset: s.dayOffset,
	title: s.title,
	notes: s.notes
});

export async function listRecipes(user: PublicUser): Promise<RecipeView[]> {
	const rows = await db()
		.select({
			recipe: recipes,
			// Column names are written out in full: inside a subquery Drizzle's unqualified "id"
			// would resolve to the inner table.
			stepCount: sql<number>`(SELECT count(*)::int FROM recipe_steps s WHERE s.recipe_id = "recipes"."id")`,
			batchCount: sql<number>`(SELECT count(*)::int FROM batches b WHERE b.recipe_id = "recipes"."id")`
		})
		.from(recipes)
		.where(eq(recipes.userId, user.id))
		.orderBy(asc(sql`lower(${recipes.name})`));
	return rows.map((r) => toView(r.recipe, r.stepCount, r.batchCount));
}

async function ownedRecipe(userId: string, recipeId: string): Promise<Recipe> {
	const [recipe] = await db()
		.select()
		.from(recipes)
		.where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)))
		.limit(1);
	if (!recipe) throw notFound('Recipe');
	return recipe;
}

export async function stepsOf(recipeId: string): Promise<RecipeStep[]> {
	return db()
		.select()
		.from(recipeSteps)
		.where(eq(recipeSteps.recipeId, recipeId))
		.orderBy(asc(recipeSteps.dayOffset), asc(recipeSteps.position));
}

export async function getRecipe(user: PublicUser, recipeId: string): Promise<RecipeDetail> {
	const recipe = await ownedRecipe(user.id, recipeId);
	const steps = await stepsOf(recipe.id);
	const [{ value: batchCount } = { value: 0 }] = await db()
		.select({ value: count() })
		.from(batches)
		.where(eq(batches.recipeId, recipe.id));
	return { ...toView(recipe, steps.length, batchCount), steps: steps.map(toStep) };
}

function columns(data: ReturnType<typeof recipeSchema.parse>) {
	return {
		name: data.name,
		kind: data.kind,
		style: data.style ?? null,
		durationDays: data.durationDays,
		targetOg: data.targetOg ?? null,
		targetFg: data.targetFg ?? null,
		targetPh: data.targetPh ?? null,
		tempMinC: data.tempMinC ?? null,
		tempMaxC: data.tempMaxC ?? null,
		notes: data.notes ?? null
	};
}

const stepRows = (recipeId: string, steps: ReturnType<typeof recipeSchema.parse>['steps']) =>
	steps.map((s, position) => ({
		recipeId,
		dayOffset: s.dayOffset,
		title: s.title,
		notes: s.notes ?? null,
		position
	}));

export async function createRecipe(user: PublicUser, input: unknown): Promise<RecipeDetail> {
	const data = parse(recipeSchema, input);
	const id = await db().transaction(async (tx) => {
		const [row] = await tx
			.insert(recipes)
			.values({ ...columns(data), userId: user.id })
			.returning({ id: recipes.id });
		if (data.steps.length) await tx.insert(recipeSteps).values(stepRows(row!.id, data.steps));
		return row!.id;
	});
	return getRecipe(user, id);
}

/** Replaces the recipe and its steps. Batches made from it keep their own copied tasks. */
export async function updateRecipe(
	user: PublicUser,
	recipeId: string,
	input: unknown
): Promise<RecipeDetail> {
	const recipe = await ownedRecipe(user.id, recipeId);
	const data = parse(recipeSchema, input);
	await db().transaction(async (tx) => {
		await tx
			.update(recipes)
			.set({ ...columns(data), updatedAt: new Date() })
			.where(eq(recipes.id, recipe.id));
		await tx.delete(recipeSteps).where(eq(recipeSteps.recipeId, recipe.id));
		if (data.steps.length) await tx.insert(recipeSteps).values(stepRows(recipe.id, data.steps));
	});
	return getRecipe(user, recipe.id);
}

export async function deleteRecipe(user: PublicUser, recipeId: string): Promise<void> {
	const recipe = await ownedRecipe(user.id, recipeId);
	await db().delete(recipes).where(eq(recipes.id, recipe.id));
}
