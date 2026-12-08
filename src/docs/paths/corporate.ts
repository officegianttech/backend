import type { OpenAPIV3 } from "openapi-types";

export const corporatePaths: OpenAPIV3.PathsObject = {
  "/corporate/roles": {
    get: {
      tags: ["Corporate · Roles"],
      summary: "List corporate workspace roles",
      operationId: "listCorporateRoles",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Active roles for the current corporate",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
    post: {
      tags: ["Corporate · Roles"],
      summary: "Create a custom corporate role",
      operationId: "createCorporateRole",
      security: [{ VendorSession: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "permissions"],
              properties: {
                name: { type: "string" },
                description: { type: "string" },
                permissions: {
                  type: "array",
                  items: { type: "string" },
                  minItems: 1,
                },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Role created",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/corporate/roles/{roleId}": {
    patch: {
      tags: ["Corporate · Roles"],
      summary: "Update a corporate role",
      operationId: "updateCorporateRole",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "roleId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                name: { type: "string" },
                description: { type: "string" },
                permissions: {
                  type: "array",
                  items: { type: "string" },
                  minItems: 1,
                },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Role updated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
    delete: {
      tags: ["Corporate · Roles"],
      summary: "Delete (archive) a custom corporate role",
      operationId: "deleteCorporateRole",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "roleId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Role archived",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/corporate/permissions": {
    get: {
      tags: ["Corporate · Roles"],
      summary: "Corporate permission catalog",
      operationId: "getCorporatePermissionCatalog",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Permission catalog for building roles",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/corporate/branches": {
    get: {
      tags: ["Corporate · Branches"],
      summary: "List corporate branches",
      operationId: "listCorporateBranches",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "status",
          in: "query",
          required: false,
          schema: { type: "string", enum: ["active", "inactive"] },
        },
      ],
      responses: {
        "200": {
          description: "Branches for the current corporate",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
    post: {
      tags: ["Corporate · Branches"],
      summary: "Create a corporate branch",
      operationId: "createCorporateBranch",
      security: [{ VendorSession: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "line1"],
              properties: {
                name: { type: "string" },
                line1: {
                  type: "string",
                  description: "Formatted address from Places or free text",
                },
                line2: { type: "string" },
                city: { type: "string" },
                state: { type: "string" },
                phone: { type: "string" },
                placeId: { type: "string", nullable: true },
                lat: { type: "number", nullable: true },
                lng: { type: "number", nullable: true },
                isPrimary: { type: "boolean" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Branch created",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/corporate/branches/{branchId}": {
    get: {
      tags: ["Corporate · Branches"],
      summary: "Get a corporate branch",
      operationId: "getCorporateBranch",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "branchId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Branch detail",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    patch: {
      tags: ["Corporate · Branches"],
      summary: "Update a corporate branch",
      operationId: "updateCorporateBranch",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "branchId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                name: { type: "string" },
                line1: { type: "string" },
                line2: { type: "string" },
                city: { type: "string" },
                state: { type: "string" },
                phone: { type: "string" },
                placeId: { type: "string", nullable: true },
                lat: { type: "number", nullable: true },
                lng: { type: "number", nullable: true },
                isPrimary: { type: "boolean" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Branch updated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/corporate/branches/{branchId}/set-primary": {
    post: {
      tags: ["Corporate · Branches"],
      summary: "Set a branch as the primary delivery location",
      operationId: "setCorporateBranchPrimary",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "branchId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Primary branch updated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/branches/{branchId}/deactivate": {
    post: {
      tags: ["Corporate · Branches"],
      summary: "Deactivate a corporate branch",
      operationId: "deactivateCorporateBranch",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "branchId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Branch deactivated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/branches/{branchId}/reactivate": {
    post: {
      tags: ["Corporate · Branches"],
      summary: "Reactivate a corporate branch",
      operationId: "reactivateCorporateBranch",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "branchId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Branch reactivated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/branches/primary": {
    put: {
      tags: ["Corporate · Branches"],
      summary: "Upsert primary branch during onboarding",
      operationId: "upsertPrimaryCorporateBranch",
      security: [{ VendorSession: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "line1"],
              properties: {
                name: { type: "string" },
                line1: { type: "string" },
                line2: { type: "string" },
                city: { type: "string" },
                state: { type: "string" },
                phone: { type: "string" },
                placeId: { type: "string", nullable: true },
                lat: { type: "number", nullable: true },
                lng: { type: "number", nullable: true },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Primary branch saved",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/corporate/approvals": {
    get: {
      tags: ["Corporate · Approvals"],
      summary: "List requisitions in the approval queue",
      description:
        "Returns non-draft requisitions (pending, approved, rejected) for approvers. Requires approvals.view or approvals.approve.",
      operationId: "listCorporateApprovals",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "status",
          in: "query",
          schema: {
            type: "string",
            enum: ["pending_approval", "approved", "rejected"],
          },
        },
        {
          name: "sort",
          in: "query",
          schema: {
            type: "string",
            enum: [
              "submitted-desc",
              "submitted-asc",
              "total-desc",
              "total-asc",
            ],
          },
        },
        { name: "page", in: "query", schema: { type: "integer", minimum: 1 } },
        {
          name: "limit",
          in: "query",
          schema: { type: "integer", minimum: 1, maximum: 100 },
        },
      ],
      responses: {
        "200": {
          description: "Paginated approval-queue requisitions",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/corporate/requisitions": {
    get: {
      tags: ["Corporate · Requisitions"],
      summary: "List corporate requisitions",
      operationId: "listCorporateRequisitions",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "status",
          in: "query",
          schema: {
            type: "string",
            enum: ["draft", "pending_approval", "approved", "rejected"],
          },
        },
        {
          name: "sort",
          in: "query",
          schema: {
            type: "string",
            enum: ["updated-desc", "updated-asc", "name-asc", "name-desc"],
          },
        },
        { name: "page", in: "query", schema: { type: "integer", minimum: 1 } },
        {
          name: "limit",
          in: "query",
          schema: { type: "integer", minimum: 1, maximum: 100 },
        },
      ],
      responses: {
        "200": {
          description: "Paginated requisitions",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
    post: {
      tags: ["Corporate · Requisitions"],
      summary: "Create a draft requisition",
      operationId: "createCorporateRequisition",
      security: [{ VendorSession: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "branchId"],
              properties: {
                name: { type: "string" },
                branchId: { type: "string" },
                note: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Requisition created",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/requisitions/{requisitionId}": {
    get: {
      tags: ["Corporate · Requisitions"],
      summary: "Get a requisition",
      operationId: "getCorporateRequisition",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "requisitionId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Requisition",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    patch: {
      tags: ["Corporate · Requisitions"],
      summary: "Update a draft requisition header",
      operationId: "updateCorporateRequisition",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "requisitionId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                name: { type: "string" },
                branchId: { type: "string" },
                note: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Requisition updated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    delete: {
      tags: ["Corporate · Requisitions"],
      summary: "Delete a draft requisition",
      operationId: "deleteCorporateRequisition",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "requisitionId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Requisition deleted",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/requisitions/{requisitionId}/lines": {
    post: {
      tags: ["Corporate · Requisitions"],
      summary: "Add or replace a line on a draft requisition",
      operationId: "upsertCorporateRequisitionLine",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "requisitionId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["productId", "quantity"],
              properties: {
                productId: { type: "string" },
                quantity: { type: "integer", minimum: 1 },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Line saved",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/requisitions/{requisitionId}/lines/{productId}": {
    patch: {
      tags: ["Corporate · Requisitions"],
      summary: "Update line quantity on a draft requisition",
      operationId: "updateCorporateRequisitionLine",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "requisitionId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
        {
          name: "productId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["quantity"],
              properties: {
                quantity: { type: "integer", minimum: 1 },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Line updated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    delete: {
      tags: ["Corporate · Requisitions"],
      summary: "Remove a line from a draft requisition",
      operationId: "removeCorporateRequisitionLine",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "requisitionId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
        {
          name: "productId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Line removed",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/requisitions/{requisitionId}/submit": {
    post: {
      tags: ["Corporate · Requisitions"],
      summary: "Submit a draft requisition for approval",
      operationId: "submitCorporateRequisition",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "requisitionId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Requisition submitted",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/requisitions/{requisitionId}/approve": {
    post: {
      tags: ["Corporate · Requisitions"],
      summary: "Approve a pending requisition",
      description:
        "Atomically reserves stock, creates one Order plus Fulfillment package(s), and marks the requisition approved. Idempotent if already approved with an order. Supply partners are never exposed to buyers.",
      operationId: "approveCorporateRequisition",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "requisitionId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                note: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description:
            "Requisition approved (includes orderId and order summary)",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/requisitions/{requisitionId}/reject": {
    post: {
      tags: ["Corporate · Requisitions"],
      summary: "Reject a pending requisition",
      operationId: "rejectCorporateRequisition",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "requisitionId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["reason"],
              properties: {
                reason: {
                  type: "string",
                  enum: [
                    "out_of_budget",
                    "wrong_items",
                    "missing_info",
                    "policy",
                    "duplicate",
                    "not_needed",
                    "wrong_branch",
                    "other",
                  ],
                },
                details: {
                  type: "string",
                  description:
                    "Optional free-text context. Required when reason is other.",
                },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Requisition rejected",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/corporate/orders": {
    get: {
      tags: ["Corporate · Orders"],
      summary: "List corporate orders",
      description:
        "Requires orders.view_all (all company orders) or orders.view_own (requester's orders only).",
      operationId: "listCorporateOrders",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "page",
          in: "query",
          schema: { type: "integer", minimum: 1, default: 1 },
        },
        {
          name: "limit",
          in: "query",
          schema: { type: "integer", minimum: 1, maximum: 100, default: 10 },
        },
        {
          name: "status",
          in: "query",
          schema: {
            type: "string",
            enum: [
              "processing",
              "partially_fulfilled",
              "fulfilled",
              "cancelled",
            ],
          },
        },
      ],
      responses: {
        "200": {
          description: "Paginated orders with fulfillments",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/corporate/orders/{orderId}": {
    get: {
      tags: ["Corporate · Orders"],
      summary: "Get a corporate order",
      operationId: "getCorporateOrder",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "orderId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Order with fulfillment packages (no supply-partner identity)",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
};
