// ============================================================
// AuthService — Authentication & JWT Token Management
// ============================================================
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const prisma = require("../config/database");
const ApiError = require("../utils/ApiError");
const SystemRecordService = require("./SystemRecordService");

class AuthService {
  /**
   * Authenticate user by UserName + Password.
   * Returns JWT token and user info with permissions.
   *
   * NOTE: Legacy app stored passwords as plain text.
   * We match plain text for backward compatibility.
   */
  static async login(userName, password, ipAddress = null) {
    if (!userName || !password) {
      throw ApiError.badRequest("UserName and Password are required.");
    }

    const user = await prisma.users.findFirst({
      where: { UserName: userName },
      select: {
        Id: true,
        Password: true,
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
    });

    if (!user) {
      throw ApiError.unauthorized("اسم المستخدم أو كلمة المرور غير صحيحة، يرجى المحاولة مرة أخرى");
    }

    // Verify password: bcrypt hashes (new users) + legacy plain-text fallback
    let passwordValid = false;
    if (/^\$2[aby]\$\d{2}\$/.test(user.Password)) {
      passwordValid = await bcrypt.compare(password, user.Password);
    } else {
      passwordValid = user.Password === password;
    }
    if (!passwordValid) {
      throw ApiError.unauthorized("اسم المستخدم أو كلمة المرور غير صحيحة، يرجى المحاولة مرة أخرى");
    }

    // Build permissions map from Roles + Users.CheckBoxMissionOrders
    const permissions = {};
    for (const role of user.Roles) {
      permissions[role.Key] = role.Value;
    }
    const missionOrdersPerm =
      user.Role === "Admin"
        ? true
        : Boolean(permissions.checkBoxMissionOrders ?? user.CheckBoxMissionOrders);
    permissions.checkBoxMissionOrders = missionOrdersPerm;

    // Create JWT payload
    const payload = {
      id: user.Id,
      userName: user.UserName,
      fullName: user.FullName,
      role: user.Role,
      isSecondaryUser: user.IsSecondaryUser,
      userId: user.UserId,
      checkBoxMissionOrders: missionOrdersPerm,
      permissions,
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || "8h",
    });

    // Log the login action asynchronously (non-blocking)
    SystemRecordService.log({
      userFullName: user.FullName,
      title: "Login",
      description: `User '${user.UserName}' logged in successfully.`,
      usersId: user.Id,
      ipAddress,
    }).catch((err) => console.error("[AuditLog Non-Blocking Error]:", err.message));

    return {
      token,
      user: {
        id: user.Id,
        fullName: user.FullName,
        userName: user.UserName,
        role: user.Role,
        isSecondaryUser: user.IsSecondaryUser,
        userId: user.UserId,
        phone: user.Phone,
        email: user.Email,
        address: user.Address,
        createdDate: user.CreatedDate,
        editedDate: user.EditedDate,
        checkBoxMissionOrders: missionOrdersPerm,
        permissions,
        // Also provide PascalCase variants to prevent any hardcoded frontend crashes
        Id: user.Id,
        FullName: user.FullName,
        UserName: user.UserName,
        Role: user.Role,
        IsSecondaryUser: user.IsSecondaryUser,
        UserId: user.UserId,
        Phone: user.Phone,
        Email: user.Email,
        Address: user.Address,
        CreatedDate: user.CreatedDate,
        EditedDate: user.EditedDate,
        CheckBoxMissionOrders: missionOrdersPerm,
        Roles: user.Roles,
      },
    };
  }

  /**
   * Hydrate the currently authenticated user profile & live permissions (/api/auth/me).
   */
  static async getCurrentUser(userId) {
    const numericId = Number(userId);
    if (!numericId || isNaN(numericId)) {
      throw ApiError.unauthorized("Invalid user session.");
    }

    const user = await prisma.users.findUnique({
      where: { Id: numericId },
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
    });

    if (!user) {
      throw ApiError.unauthorized("User account no longer exists.");
    }

    const permissions = {};
    for (const r of user.Roles || []) {
      permissions[r.Key] = r.Value;
    }
    const missionOrdersPerm =
      user.Role === "Admin"
        ? true
        : Boolean(permissions.checkBoxMissionOrders ?? user.CheckBoxMissionOrders);
    permissions.checkBoxMissionOrders = missionOrdersPerm;

    return {
      id: user.Id,
      fullName: user.FullName,
      userName: user.UserName,
      role: user.Role,
      isSecondaryUser: user.IsSecondaryUser,
      userId: user.UserId,
      phone: user.Phone,
      email: user.Email,
      address: user.Address,
      createdDate: user.CreatedDate,
      editedDate: user.EditedDate,
      checkBoxMissionOrders: missionOrdersPerm,
      permissions,
      Id: user.Id,
      FullName: user.FullName,
      UserName: user.UserName,
      Role: user.Role,
      IsSecondaryUser: user.IsSecondaryUser,
      UserId: user.UserId,
      Phone: user.Phone,
      Email: user.Email,
      Address: user.Address,
      CreatedDate: user.CreatedDate,
      EditedDate: user.EditedDate,
      CheckBoxMissionOrders: missionOrdersPerm,
      Roles: user.Roles,
    };
  }
}

module.exports = AuthService;
