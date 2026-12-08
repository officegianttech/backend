import type { OpenAPIV3 } from "openapi-types";

/** Admin staff, roles, and vendor management paths. */
export const adminPaths: OpenAPIV3.PathsObject = {
  "/admin/permissions": {
    get: {
      tags: ["Admin · Roles"],
      summary: "List permission catalog",
      operationId: "listPermissions",
      security: [{ StaffSession: [] }],
      responses: {
        "200": {
          description: "Permission groups",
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
  "/admin/roles": {
    get: {
      tags: ["Admin · Roles"],
      summary: "List roles",
      operationId: "listRoles",
      security: [{ StaffSession: [] }],
      parameters: [
        { $ref: "#/components/parameters/Page" },
        { $ref: "#/components/parameters/Limit" },
      ],
      responses: {
        "200": {
          description: "Paginated roles",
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
      tags: ["Admin · Roles"],
      summary: "Create role",
      operationId: "createRole",
      security: [{ StaffSession: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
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
      },
    },
  },
  "/admin/roles/{roleId}": {
    get: {
      tags: ["Admin · Roles"],
      summary: "Get role",
      operationId: "getRole",
      security: [{ StaffSession: [] }],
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
          description: "Role detail",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    patch: {
      tags: ["Admin · Roles"],
      summary: "Update role",
      operationId: "updateRole",
      security: [{ StaffSession: [] }],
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
            schema: { type: "object", additionalProperties: true },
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
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    delete: {
      tags: ["Admin · Roles"],
      summary: "Delete role",
      operationId: "deleteRole",
      security: [{ StaffSession: [] }],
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
          description: "Role deleted",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/admin/staff": {
    get: {
      tags: ["Admin · Staff"],
      summary: "List staff members",
      operationId: "listStaff",
      security: [{ StaffSession: [] }],
      parameters: [
        { $ref: "#/components/parameters/Page" },
        { $ref: "#/components/parameters/Limit" },
      ],
      responses: {
        "200": {
          description: "Paginated staff",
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
      tags: ["Admin · Staff"],
      summary: "Invite staff member",
      operationId: "inviteStaff",
      security: [{ StaffSession: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
      responses: {
        "201": {
          description: "Invite sent",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/admin/staff/{staffId}/resend-invite": {
    post: {
      tags: ["Admin · Staff"],
      summary: "Resend staff invite",
      operationId: "resendStaffInvite",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "staffId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Invite resent",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/admin/staff/{staffId}/invite": {
    delete: {
      tags: ["Admin · Staff"],
      summary: "Cancel staff invite",
      operationId: "cancelStaffInvite",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "staffId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Invite cancelled",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/admin/staff/{staffId}/role": {
    patch: {
      tags: ["Admin · Staff"],
      summary: "Update staff role",
      operationId: "updateStaffRole",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "staffId",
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
              required: ["roleId"],
              properties: { roleId: { type: "string" } },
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
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/admin/staff/{staffId}/status": {
    patch: {
      tags: ["Admin · Staff"],
      summary: "Enable or disable staff",
      operationId: "updateStaffStatus",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "staffId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
      responses: {
        "200": {
          description: "Status updated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/admin/vendors": {
    get: {
      tags: ["Admin · Vendors"],
      summary: "List vendors",
      operationId: "listAdminVendors",
      security: [{ StaffSession: [] }],
      parameters: [
        { $ref: "#/components/parameters/Page" },
        { $ref: "#/components/parameters/Limit" },
        {
          name: "status",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: [
              "onboarding",
              "pending_review",
              "approved",
              "action_required",
              "rejected",
              "suspended",
            ],
          },
        },
        {
          name: "sort",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: [
              "name-asc",
              "name-desc",
              "joined-newest",
              "joined-oldest",
            ],
          },
        },
        {
          name: "q",
          in: "query",
          required: false,
          schema: { type: "string" },
          description: "Search trading name, email, phone, or registration",
        },
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description: "Paginated vendors",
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
  "/admin/vendors/metrics": {
    get: {
      tags: ["Admin · Vendors"],
      summary: "Vendor metrics",
      operationId: "getAdminVendorMetrics",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description: "Vendor metrics buckets with MoM and series",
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
  "/admin/corporates": {
    get: {
      tags: ["Admin · Corporates"],
      summary: "List corporates",
      operationId: "listAdminCorporates",
      security: [{ StaffSession: [] }],
      parameters: [
        { $ref: "#/components/parameters/Page" },
        { $ref: "#/components/parameters/Limit" },
        {
          name: "status",
          in: "query",
          required: false,
          schema: { type: "string", enum: ["active", "suspended"] },
        },
        {
          name: "sort",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: [
              "name-asc",
              "name-desc",
              "joined-newest",
              "joined-oldest",
            ],
          },
        },
        {
          name: "q",
          in: "query",
          required: false,
          schema: { type: "string" },
          description: "Search business name, CAC, email, or phone",
        },
        {
          name: "onboarding",
          in: "query",
          required: false,
          schema: { type: "string", enum: ["complete", "incomplete"] },
        },
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description: "Paginated corporates",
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
  "/admin/corporates/metrics": {
    get: {
      tags: ["Admin · Corporates"],
      summary: "Corporate metrics",
      operationId: "getAdminCorporateMetrics",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description: "Corporate metrics buckets with MoM and series",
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
  "/admin/corporates/{corporateId}": {
    get: {
      tags: ["Admin · Corporates"],
      summary: "Get corporate",
      operationId: "getAdminCorporate",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "corporateId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Corporate detail",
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
  "/admin/corporates/{corporateId}/suspend": {
    post: {
      tags: ["Admin · Corporates"],
      summary: "Suspend corporate",
      operationId: "suspendAdminCorporate",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "corporateId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Corporate suspended",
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
  "/admin/corporates/{corporateId}/reinstate": {
    post: {
      tags: ["Admin · Corporates"],
      summary: "Reinstate corporate",
      operationId: "reinstateAdminCorporate",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "corporateId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Corporate reinstated",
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
  "/admin/vendors/{vendorId}/review": {
    post: {
      tags: ["Admin · Vendors"],
      summary: "Approve or reject vendor onboarding",
      operationId: "reviewAdminVendor",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "vendorId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
      responses: {
        "200": {
          description: "Vendor reviewed",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/admin/vendors/{vendorId}/suspend": {
    post: {
      tags: ["Admin · Vendors"],
      summary: "Suspend vendor",
      operationId: "suspendAdminVendor",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "vendorId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Vendor suspended",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/admin/vendors/{vendorId}/reinstate": {
    post: {
      tags: ["Admin · Vendors"],
      summary: "Reinstate vendor",
      operationId: "reinstateAdminVendor",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "vendorId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Vendor reinstated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
};
