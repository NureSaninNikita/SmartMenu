package com.example.smartmenu

import android.content.Context
import com.example.smartmenu.data.repository.AdminRepository
import com.example.smartmenu.data.repository.AuthRepository
import com.example.smartmenu.data.repository.MenuRepository
import com.example.smartmenu.data.repository.RestaurantsRepository
import com.example.smartmenu.network.ApiClient
import com.example.smartmenu.network.NetworkMonitor
import com.example.smartmenu.network.SessionManager
import com.example.smartmenu.network.SmartMenuApi

class AppContainer(context: Context) {
    val appContext: Context = context.applicationContext
    val sessionManager: SessionManager = SessionManager(appContext)
    val networkMonitor: NetworkMonitor = NetworkMonitor(appContext)
    val api: SmartMenuApi = ApiClient.getApi(sessionManager)
    val authRepository: AuthRepository = AuthRepository(api, sessionManager)
    val restaurantsRepository: RestaurantsRepository = RestaurantsRepository(api)
    val menuRepository: MenuRepository = MenuRepository(api)
    val adminRepository: AdminRepository = AdminRepository(api)
}