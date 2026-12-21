import type { FastifyInstance } from "fastify";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { normalizePhone } from "../lib/phone";
import { sellerPhotoDirectory } from "../lib/seller-photos";

const catalogQuery = z.object({
  q: z.string().trim().max(100).optional(),
  brand: z.string().trim().max(60).optional(),
  category: z.string().trim().max(60).optional(),
  group: z.string().trim().max(100).optional(),
  minPrice: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
  maxPrice: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

const leadSchema = z.object({
  sellerSlug: z.string().trim().min(1).max(180),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(10).max(30),
  email: z.string().trim().email().max(254),
  message: z.string().trim().max(2000).optional(),
  bestContactTime: z.string().trim().max(100).optional(),
  motorcycleSlug: z.string().trim().max(180).optional(),
  sourcePage: z.string().trim().max(500).optional(),
  utm: z.record(z.string(), z.string().max(200)).optional(),
  consent: z.literal(true),
});

function publicMotorcycle<T extends {
  priceCents: bigint;
  promotionalCents: bigint | null;
}>(motorcycle: T) {
  return {
    ...motorcycle,
    priceCents: motorcycle.priceCents.toString(),
    promotionalCents: motorcycle.promotionalCents?.toString() ?? null,
  };
}

export async function publicRoutes(app: FastifyInstance) {
  app.get("/motorcycle-groups", {
    schema: { tags: ["public"], summary: "Listar grupos de motocicletas" },
  }, async (_request, reply) => {
    const items = await prisma.motorcycleOption.findMany({
      where: { type: "GROUP" },
      orderBy: { value: "asc" },
      select: { id: true, value: true },
    });
    return reply.send({ items });
  });

  app.get("/seller-photos/:filename", {
    schema: { tags: ["public"], summary: "Consultar foto pública do perfil de vendedor" },
  }, async (request, reply) => {
    const { filename } = z.object({
      filename: z.string().regex(/^[0-9a-f-]{36}\.(?:jpg|png|webp)$/i),
    }).parse(request.params);
    const contentTypes = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
    const extension = filename.split(".").at(-1) as keyof typeof contentTypes;
    let image: Buffer;
    try {
      image = await readFile(join(sellerPhotoDirectory, filename));
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        return reply.code(404).send({ error: "not_found", message: "Foto não encontrada." });
      }
      throw error;
    }
    return reply
      .type(contentTypes[extension])
      .header("cross-origin-resource-policy", "cross-origin")
      .header("cache-control", "public, max-age=31536000, immutable")
      .send(image);
  });

  app.get("/motorcycles", {
    schema: { tags: ["public"], summary: "Listar motos publicadas", querystring: { type: "object" } },
  }, async (request, reply) => {
    const query = catalogQuery.parse(request.query);
    const where: Prisma.MotorcycleWhereInput = {
      isPublished: true,
      status: "AVAILABLE",
      ...(query.brand ? { brand: { equals: query.brand, mode: "insensitive" } } : {}),
      ...(query.category ? { category: { equals: query.category, mode: "insensitive" } } : {}),
      ...(query.group ? { group: { equals: query.group, mode: "insensitive" } } : {}),
      ...(query.q ? {
        OR: [
          { brand: { contains: query.q, mode: "insensitive" } },
          { model: { contains: query.q, mode: "insensitive" } },
          { version: { contains: query.q, mode: "insensitive" } },
        ],
      } : {}),
      ...(query.minPrice !== undefined ? { priceCents: { gte: BigInt(query.minPrice * 100) } } : {}),
      ...(query.maxPrice !== undefined ? {
        priceCents: { ...(query.minPrice !== undefined ? { gte: BigInt(query.minPrice * 100) } : {}), lte: BigInt(query.maxPrice * 100) },
      } : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.motorcycle.findMany({
        where,
        orderBy: [
          { category: { sort: "asc", nulls: "last" } },
          { brand: "asc" },
          { model: "asc" },
          { version: "asc" },
          { id: "asc" },
        ],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: { images: { orderBy: { position: "asc" } } },
      }),
      prisma.motorcycle.count({ where }),
    ]);
    return reply.send({
      items: items.map(publicMotorcycle),
      pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
    });
  });

  app.get("/motorcycles/:slug", {
    schema: { tags: ["public"], summary: "Consultar detalhes de uma moto" },
  }, async (request, reply) => {
    const { slug } = z.object({ slug: z.string().max(180) }).parse(request.params);
    const motorcycle = await prisma.motorcycle.findFirst({
      where: { slug, isPublished: true, status: "AVAILABLE" },
      include: {
        images: { orderBy: { position: "asc" } },
        primarySeller: { select: { name: true, slug: true, phone: true, whatsapp: true } },
      },
    });
    if (!motorcycle) return reply.code(404).send({ error: "not_found", message: "Motocicleta não encontrada." });
    return reply.send({ motorcycle: publicMotorcycle(motorcycle) });
  });

  app.get("/sellers/:slug", {
    schema: { tags: ["public"], summary: "Consultar catálogo de vendedor" },
  }, async (request, reply) => {
    const { slug } = z.object({ slug: z.string().max(180) }).parse(request.params);
    const seller = await prisma.seller.findFirst({
      where: { slug, isActive: true },
      select: {
        id: true, name: true, slug: true, bio: true, photoUrl: true, whatsapp: true,
        primaryMotos: {
          where: { isPublished: true, status: "AVAILABLE" },
          include: { images: { orderBy: { position: "asc" } } },
        },
        motorcycles: {
          where: { motorcycle: { isPublished: true, status: "AVAILABLE" } },
          include: { motorcycle: { include: { images: { orderBy: { position: "asc" } } } } },
        },
      },
    });
    if (!seller) return reply.code(404).send({ error: "not_found", message: "Vendedor não encontrado." });
    const motorcyclesAvailableToAll = await prisma.motorcycle.findMany({
      where: {
        isPublished: true,
        status: "AVAILABLE",
        availableToAllSellers: true,
      },
      include: { images: { orderBy: { position: "asc" } } },
    });
    return reply.send({
      seller: {
        ...seller,
        motorcycles: [
          ...seller.primaryMotos,
          ...seller.motorcycles.map(({ motorcycle }) => motorcycle),
          ...motorcyclesAvailableToAll,
        ].filter((motorcycle, index, list) => list.findIndex((item) => item.id === motorcycle.id) === index)
          .sort((left, right) => {
            if (!left.category && right.category) return 1;
            if (left.category && !right.category) return -1;
            return (left.category ?? "").localeCompare(right.category ?? "", "pt-BR", { sensitivity: "base" })
              || left.brand.localeCompare(right.brand, "pt-BR", { sensitivity: "base" })
              || left.model.localeCompare(right.model, "pt-BR", { sensitivity: "base" })
              || (left.version ?? "").localeCompare(right.version ?? "", "pt-BR", { sensitivity: "base" })
              || left.id.localeCompare(right.id);
          })
          .map(publicMotorcycle),
      },
    });
  });

  app.get("/sellers", {
    schema: { tags: ["public"], summary: "Listar vendedores ativos" },
  }, async (_request, reply) => {
    const sellers = await prisma.seller.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { name: true, slug: true, bio: true, photoUrl: true, whatsapp: true },
    });
    return reply.send({ items: sellers });
  });

  app.post("/leads", {
    config: { rateLimit: { max: 10, timeWindow: "15 minutes" } },
    schema: {
      tags: ["public"],
      summary: "Registrar interesse no catálogo",
      body: {
        type: "object",
        required: ["sellerSlug", "name", "phone", "email", "consent"],
        properties: {
          name: { type: "string", minLength: 2 },
          phone: { type: "string", description: "Telefone com DDD." },
          email: { type: "string", format: "email", maxLength: 254 },
          message: { type: "string" },
          bestContactTime: { type: "string" },
          motorcycleSlug: { type: "string" },
          sellerSlug: { type: "string" },
          sourcePage: { type: "string" },
          utm: { type: "object", additionalProperties: { type: "string" } },
          consent: { type: "boolean", enum: [true] },
        },
      },
    },
  }, async (request, reply) => {
    const body = leadSchema.parse(request.body);
    const normalizedPhone = normalizePhone(body.phone);
    if (!normalizedPhone) {
      return reply.code(400).send({ error: "invalid_phone", message: "Informe um telefone com DDD válido." });
    }

    const rawIdempotencyKey = request.headers["idempotency-key"];
    if (rawIdempotencyKey !== undefined && (typeof rawIdempotencyKey !== "string" || rawIdempotencyKey.length > 100)) {
      return reply.code(400).send({ error: "invalid_idempotency_key", message: "Chave de idempotência inválida." });
    }
    const key = typeof rawIdempotencyKey === "string" ? rawIdempotencyKey : undefined;
    if (key) {
      const replay = await prisma.idempotencyRecord.findUnique({
        where: { key },
        include: { lead: { select: { id: true, normalizedPhone: true } } },
      });
      if (replay) {
        if (replay.lead.normalizedPhone !== normalizedPhone) {
          return reply.code(409).send({ error: "idempotency_conflict", message: "A chave já foi utilizada em outra solicitação." });
        }
        return reply.send({ message: "Recebemos seu interesse. A equipe entrará em contato.", leadId: replay.lead.id });
      }
    }

    const motorcycle = body.motorcycleSlug
      ? await prisma.motorcycle.findFirst({
        where: { slug: body.motorcycleSlug, isPublished: true, status: "AVAILABLE" },
        select: { id: true, primarySellerId: true },
      })
      : null;
    if (body.motorcycleSlug && !motorcycle) {
      return reply.code(409).send({ error: "unavailable", message: "Esta motocicleta não está mais disponível." });
    }
    const seller = await prisma.seller.findFirst({
      where: { slug: body.sellerSlug, isActive: true },
      select: { id: true },
    });
    if (!seller) {
      return reply.code(404).send({ error: "seller_not_found", message: "Vendedor não encontrado." });
    }

    const email = body.email || undefined;
    let lead: { id: string };
    try {
      lead = await prisma.$transaction(async (tx) => {
        if (key) {
          const replay = await tx.idempotencyRecord.findUnique({
            where: { key },
            include: { lead: { select: { id: true, normalizedPhone: true } } },
          });
          if (replay) {
            if (replay.lead.normalizedPhone !== normalizedPhone) throw new Error("idempotency_conflict");
            return replay.lead;
          }
        }

        const record = await tx.lead.upsert({
          where: { normalizedPhone },
          create: {
            name: body.name,
            phone: body.phone,
            normalizedPhone,
            email,
            message: body.message,
            bestContactTime: body.bestContactTime,
            source: body.utm?.utm_source ?? "catalog",
            sourcePage: body.sourcePage,
            utm: (body.utm ?? {}) as Prisma.InputJsonValue,
            motorcycleId: motorcycle?.id,
            sellerId: seller.id,
            stageHistory: { create: { toStage: "NEW" } },
          },
          update: {
            sellerId: seller.id,
            ...(email ? { email } : {}),
            ...(body.message ? { message: body.message } : {}),
            ...(body.bestContactTime ? { bestContactTime: body.bestContactTime } : {}),
          },
        });

        if (motorcycle) {
          await tx.leadInterest.upsert({
            where: { leadId_motorcycleId: { leadId: record.id, motorcycleId: motorcycle.id } },
            create: { leadId: record.id, motorcycleId: motorcycle.id },
            update: {},
          });
        }
        await tx.leadActivity.create({
          data: {
            leadId: record.id,
            type: "CREATED",
            content: "Interesse recebido pelo catálogo público.",
            metadata: { sourcePage: body.sourcePage ?? "", motorcycleSlug: body.motorcycleSlug ?? "" },
          },
        });
        await tx.consentRecord.upsert({
          where: { leadId: record.id },
          create: { leadId: record.id, purpose: "Contato sobre solicitação comercial", accepted: true, policyVersion: "1" },
          update: { accepted: true, purpose: "Contato sobre solicitação comercial" },
        });
        if (key) await tx.idempotencyRecord.create({ data: { key, leadId: record.id } });
        return record;
      });
    } catch (error) {
      if (error instanceof Error && error.message === "idempotency_conflict") {
        return reply.code(409).send({ error: "idempotency_conflict", message: "A chave já foi utilizada em outra solicitação." });
      }
      if (key && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const replay = await prisma.idempotencyRecord.findUnique({
          where: { key },
          include: { lead: { select: { id: true, normalizedPhone: true } } },
        });
        if (replay?.lead.normalizedPhone === normalizedPhone) {
          return reply.send({ message: "Recebemos seu interesse. A equipe entrará em contato.", leadId: replay.lead.id });
        }
        if (replay) {
          return reply.code(409).send({ error: "idempotency_conflict", message: "A chave já foi utilizada em outra solicitação." });
        }
      }
      throw error;
    }

    return reply.code(201).send({ message: "Recebemos seu interesse. A equipe entrará em contato.", leadId: lead.id });
  });
}
