// ============================================================
// UsersService — Centralized CRUD for Users & Roles
// Implements conditional data access (Admin sees all, others see own)
// Matches existing RafatDB schema exactly.
// ============================================================
const prisma = require("../config/database");
const bcrypt = require("bcryptjs");
const ApiError = require("../utils/ApiError");
const SystemRecordService = require("./SystemRecordService");
const { ROLES } = require("../config/constants");
const { invalidateUserPermissionsCache } = require("../middleware/auth");

const BCRYPT_ROUNDS = 10;

class UsersService {
  // ──────────────────────────────────────────────
  // READ — List users (conditional access)
  // ──────────────────────────────────────────────
  static async getAll(requestingUser, page = 1, limit = 50, search = "") {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);
    const skip = (safePage - 1) * safeLimit;

    const where =
      requestingUser.role === ROLES.ADMIN
        ? {}
        : { UserId: requestingUser.userName };

    const trimmedSearch = (search || "").trim();
    if (trimmedSearch) {
      const tokens = trimmedSearch.split(/\s+/).filter(Boolean);
      if (tokens.length > 0) {
        where.AND = tokens.map((token) => ({
          OR: [
            { FullName: { contains: token } },
            { UserName: { contains: token } },
          ],
        }));
      }
    }

    const [total, users] = await Promise.all([
      prisma.users.count({ where }),
      prisma.users.findMany({
        where,
        skip,
        take: safeLimit,
        select: {
          Id: true,
          FullName: true,
          UserName: true,
          Role: true,
          IsSecondaryUser: true,
          UserId: true,
          Phone: true,
          Email: true,
          Address: true,
          CreatedDate: true,
          EditedDate: true,
          CheckBoxMissionOrders: true,
          Roles: { select: { Key: true, Value: true } },
        },
        orderBy: { CreatedDate: "desc" },
      }),
    ]);

    return {
      data: users,
      meta: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      }
    };
  }

  // ──────────────────────────────────────────────
  // READ — Single user by ID
  // ──────────────────────────────────────────────
  static async getById(id, requestingUser) {
    const user = await prisma.users.findUnique({
      where: { Id: id },
      include: { Roles: true },
    });

    if (!user) {
      throw ApiError.notFound(`User with ID ${id} not found.`);
    }

    // Non-admin users can only view their own linked records
    if (
      requestingUser.role !== ROLES.ADMIN &&
      user.UserId !== requestingUser.userName &&
      user.UserName !== requestingUser.userName
    ) {
      throw ApiError.forbidden("You do not have access to this user.");
    }

    const { Password, ...safe } = user;
    return safe;
  }

  // ──────────────────────────────────────────────
  // CREATE — Add a new user with roles
  // ──────────────────────────────────────────────
  static async create(data, requestingUser) {
    if (requestingUser.role !== ROLES.ADMIN) {
      throw ApiError.forbidden("Only administrators can create users.");
    }
    if (!data.userName || !data.password || !data.fullName) {
      throw ApiError.badRequest("FullName, UserName, and Password are required.");
    }

    // Check for duplicate UserName
    const existing = await prisma.users.findFirst({
      where: { UserName: data.userName },
    });

    if (existing) {
      throw ApiError.conflict(`UserName '${data.userName}' is already taken.`);
    }

    const now = new Date();
    const hashedPassword = await bcrypt.hash(String(data.password), BCRYPT_ROUNDS);
    const effectiveRole = data.role || ROLES.USER;
    const incomingRoles = Array.isArray(data.roles) ? data.roles : [];
    const moEntry = incomingRoles.find((r) => r.key === "checkBoxMissionOrders");
    const checkBoxMissionOrders =
      effectiveRole === ROLES.ADMIN
        ? true
        : Boolean(moEntry !== undefined ? moEntry.value : data.checkBoxMissionOrders);

    const normalizedRoles = [
      ...incomingRoles.filter((r) => r.key !== "checkBoxMissionOrders"),
      { key: "checkBoxMissionOrders", value: checkBoxMissionOrders },
    ];

    const user = await prisma.users.create({
      data: {
        FullName: data.fullName,
        UserName: data.userName,
        Password: hashedPassword,
        Role: effectiveRole,
        IsSecondaryUser: data.isSecondaryUser || false,
        UserId: data.userId || "",
        Phone: data.phone || null,
        Email: data.email || null,
        Address: data.address || null,
        CreatedDate: now,
        EditedDate: now,
        CheckBoxMissionOrders: checkBoxMissionOrders,
        Roles: {
          create: normalizedRoles.map((r) => ({
            Key: r.key,
            Value: Boolean(r.value),
          })),
        },
      },
      include: { Roles: true },
    });

    // Audit log
    await SystemRecordService.log({
      userFullName: requestingUser.fullName,
      title: "إضافة مستخدم جديد",
      description: `تمت إضافة المستخدم '${user.UserName}' بواسطة '${requestingUser.userName}'.`,
      usersId: requestingUser.id,
      ipAddress: requestingUser.ipAddress,
    });

    const { Password, ...safe } = user;
    invalidateUserPermissionsCache(user.Id);
    return safe;
  }

  // ──────────────────────────────────────────────
  // UPDATE — Edit user and replace their roles
  // ──────────────────────────────────────────────
  static async update(id, data, requestingUser) {
    if (requestingUser.role !== ROLES.ADMIN) {
      throw ApiError.forbidden("Only administrators can update users.");
    }

    const existing = await prisma.users.findUnique({ where: { Id: id } });

    if (!existing) {
      throw ApiError.notFound(`User with ID ${id} not found.`);
    }

    // Check uniqueness if UserName is changing
    if (data.userName && data.userName !== existing.UserName) {
      const duplicate = await prisma.users.findFirst({
        where: { UserName: data.userName },
      });
      if (duplicate) {
        throw ApiError.conflict(`UserName '${data.userName}' is already taken.`);
      }
    }

    const hashedPassword = data.password
      ? await bcrypt.hash(String(data.password), BCRYPT_ROUNDS)
      : null;

    const effectiveRole = data.role ?? existing.Role;
    const incomingRoles = Array.isArray(data.roles) ? data.roles : null;
    const moEntry = incomingRoles
      ? incomingRoles.find((r) => r.key === "checkBoxMissionOrders")
      : undefined;

    let checkBoxMissionOrders = existing.CheckBoxMissionOrders;
    if (effectiveRole === ROLES.ADMIN) {
      checkBoxMissionOrders = true;
    } else if (moEntry !== undefined) {
      checkBoxMissionOrders = Boolean(moEntry.value);
    } else if (data.checkBoxMissionOrders !== undefined) {
      checkBoxMissionOrders = Boolean(data.checkBoxMissionOrders);
    }

    // Use a transaction: update user + delete old roles + create new roles
    const user = await prisma.$transaction(async (tx) => {
      await tx.users.update({
        where: { Id: id },
        data: {
          FullName: data.fullName ?? existing.FullName,
          UserName: data.userName ?? existing.UserName,
          ...(hashedPassword && { Password: hashedPassword }),
          Role: effectiveRole,
          IsSecondaryUser: data.isSecondaryUser ?? existing.IsSecondaryUser,
          UserId: data.userId !== undefined ? data.userId : existing.UserId,
          Phone: data.phone !== undefined ? data.phone : existing.Phone,
          Email: data.email !== undefined ? data.email : existing.Email,
          Address: data.address !== undefined ? data.address : existing.Address,
          CheckBoxMissionOrders: Boolean(checkBoxMissionOrders),
          EditedDate: new Date(),
        },
      });

      // Replace roles only if provided
      if (incomingRoles !== null) {
        const normalizedRoles = [
          ...incomingRoles.filter((r) => r.key !== "checkBoxMissionOrders"),
          { key: "checkBoxMissionOrders", value: Boolean(checkBoxMissionOrders) },
        ];
        await tx.roles.deleteMany({ where: { UsersId: id } });
        if (normalizedRoles.length > 0) {
          await tx.roles.createMany({
            data: normalizedRoles.map((r) => ({
              Key: r.key,
              Value: Boolean(r.value),
              UsersId: id,
            })),
          });
        }
      } else if (data.checkBoxMissionOrders !== undefined || data.role !== undefined) {
        await tx.roles.deleteMany({
          where: { UsersId: id, Key: "checkBoxMissionOrders" },
        });
        await tx.roles.create({
          data: {
            Key: "checkBoxMissionOrders",
            Value: Boolean(checkBoxMissionOrders),
            UsersId: id,
          },
        });
      }

      return tx.users.findUnique({
        where: { Id: id },
        include: { Roles: true },
      });
    });

    // Audit log
    await SystemRecordService.log({
      userFullName: requestingUser.fullName,
      title: "تعديل مستخدم",
      description: `تم تعديل بيانات المستخدم '${user.UserName}' بواسطة '${requestingUser.userName}'.`,
      usersId: requestingUser.id,
      ipAddress: requestingUser.ipAddress,
    });

    const { Password, ...safe } = user;
    invalidateUserPermissionsCache(id);
    return safe;
  }

  // ──────────────────────────────────────────────
  // DELETE — Remove a user and cascade their roles
  // ──────────────────────────────────────────────
  static async delete(id, requestingUser) {
    if (requestingUser.role !== ROLES.ADMIN) {
      throw ApiError.forbidden("Only administrators can delete users.");
    }

    const existing = await prisma.users.findUnique({ where: { Id: id } });

    if (!existing) {
      throw ApiError.notFound(`User with ID ${id} not found.`);
    }

    // Prevent deleting yourself
    if (existing.UserName === requestingUser.userName) {
      throw ApiError.badRequest("You cannot delete your own account.");
    }

    // Manual cascade: delete SystemRecords referencing this UsersId,
    // then Roles, then the User itself — prevents FK constraint crash.
    await prisma.$transaction([
      prisma.systemRecords.deleteMany({ where: { UsersId: id } }),
      prisma.roles.deleteMany({ where: { UsersId: id } }),
      prisma.users.delete({ where: { Id: id } }),
    ]);

    // Audit log (no usersId since the user is gone)
    await SystemRecordService.log({
      userFullName: requestingUser.fullName,
      title: "حذف مستخدم",
      description: `تم حذف المستخدم '${existing.UserName}' بواسطة '${requestingUser.userName}'.`,
      usersId: requestingUser.id,
      ipAddress: requestingUser.ipAddress,
    });

    invalidateUserPermissionsCache(id);
    return { message: `User '${existing.UserName}' has been deleted.` };
  }
}

module.exports = UsersService;
