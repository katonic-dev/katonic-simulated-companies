"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_agent_security_policy_and_playbook_qa.py",
    "tests/test_scenarios_page.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_ai_assistant_red_team_test.py",
    "tests/test_workflow_steps_attack_technique_coverage_map.py",
    "tests/test_workflow_steps_board_security_report.py",
    "tests/test_workflow_steps_cloud_posture_finding_triage.py",
    "tests/test_workflow_steps_containment_request_preparation.py",
    "tests/test_workflow_steps_customer_security_questionnaire_draft.py",
    "tests/test_workflow_steps_data_loss_alert_triage.py",
    "tests/test_workflow_steps_detection_rule_draft.py",
    "tests/test_workflow_steps_dormant_and_ownerless_account_check.py",
    "tests/test_workflow_steps_indicator_sighting_check.py",
    "tests/test_workflow_steps_noisy_detection_rule_report.py",
    "tests/test_workflow_steps_non_human_identity_review.py",
    "tests/test_workflow_steps_penetration_test_finding_tracker.py",
    "tests/test_workflow_steps_phishing_reporter_reply.py",
    "tests/test_workflow_steps_phishing_simulation_results_summary.py",
    "tests/test_workflow_steps_privileged_access_review_preparation.py",
    "tests/test_workflow_steps_privileged_group_change_review.py",
    "tests/test_workflow_steps_reported_phishing_email_triage.py",
    "tests/test_workflow_steps_risky_sign_in_investigation.py",
    "tests/test_workflow_steps_security_advisory_exposure_check.py",
    "tests/test_workflow_steps_security_alert_triage_preparation.py",
    "tests/test_workflow_steps_security_case_escalation_summary.py",
    "tests/test_workflow_steps_security_exception_request_review.py",
    "tests/test_workflow_steps_security_incident_fact_sheet.py",
    "tests/test_workflow_steps_security_incident_severity_check.py",
    "tests/test_workflow_steps_security_incident_timeline.py",
    "tests/test_workflow_steps_security_operations_metrics_report.py",
    "tests/test_workflow_steps_security_playbook_evidence_checklist.py",
    "tests/test_workflow_steps_security_post_incident_report.py",
    "tests/test_workflow_steps_security_shift_handover.py",
    "tests/test_workflow_steps_sensitive_file_exposure_report.py",
    "tests/test_workflow_steps_supplier_security_evidence_review.py",
    "tests/test_workflow_steps_threat_intelligence_briefing.py",
    "tests/test_workflow_steps_vulnerability_fix_shortlist.py",
    "tests/test_workflow_steps_vulnerability_remediation_request.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_built_so_far_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_one_company.py": [
        "test_no_id_and_no_prefix_is_shared_with_another_service_of_the_company",
        "test_the_people_only_this_service_names_have_ids_demo_company_does_not_use",
        "test_the_register_is_demo_companys_register"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
